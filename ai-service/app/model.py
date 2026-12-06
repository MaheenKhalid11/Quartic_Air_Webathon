"""Model loading, preprocessing, inference and Grad-CAM heatmaps."""
import base64
import io
import json
import time
from pathlib import Path

import joblib
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torchvision
import torchxrayvision as xrv
from PIL import Image
from pytorch_grad_cam import GradCAM
from pytorch_grad_cam.utils.model_targets import ClassifierOutputTarget

WEIGHTS_DIR = Path(__file__).resolve().parent.parent / "weights"
FINDINGS_MODEL = "densenet121-res224-all"
HEURISTIC_WEIGHTS = {
    "Consolidation": 0.22,
    "Infiltration": 0.20,
    "Fibrosis": 0.14,
    "Lung Opacity": 0.14,
    "Effusion": 0.10,
    "Pleural_Thickening": 0.10,
    "Lung Lesion": 0.10,
}

torch.set_num_threads(max(1, torch.get_num_threads()))

_transform = torchvision.transforms.Compose([xrv.datasets.XRayCenterCrop(), xrv.datasets.XRayResizer(224)])


def preprocess(img: Image.Image) -> torch.Tensor:
    """PIL image -> normalised tensor [1, 1, 224, 224] as torchxrayvision expects."""
    arr = np.asarray(img.convert("L"), dtype=np.float32)
    arr = xrv.datasets.normalize(arr, 255)
    arr = arr[None, ...]
    arr = _transform(arr)
    return torch.from_numpy(arr).unsqueeze(0).float()


def pooled_features(model, x: torch.Tensor) -> torch.Tensor:
    feats = model.features(x)
    feats = F.relu(feats, inplace=False)
    feats = F.adaptive_avg_pool2d(feats, (1, 1))
    return torch.flatten(feats, 1)


class TBNet(nn.Module):
    """DenseNet backbone + linear TB head (scaler folded in), so Grad-CAM can flow through."""

    def __init__(self, backbone, head: nn.Linear):
        super().__init__()
        self.backbone = backbone
        self.head = head

    def forward(self, x):
        return self.head(pooled_features(self.backbone, x))


def build_head(path: Path):
    bundle = joblib.load(path)
    scaler, clf = bundle["scaler"], bundle["clf"]
    scale = np.where(scaler.scale_ == 0, 1.0, scaler.scale_)
    w = clf.coef_[0] / scale
    b = clf.intercept_[0] - np.sum(clf.coef_[0] * scaler.mean_ / scale)
    head = nn.Linear(1024, 1)
    with torch.no_grad():
        head.weight.copy_(torch.tensor(w, dtype=torch.float32).unsqueeze(0))
        head.bias.copy_(torch.tensor([b], dtype=torch.float32))
    head.eval()
    return head, bundle.get("version", "logreg-v1")


class Analyzer:
    def __init__(self):
        t0 = time.time()
        self.model = xrv.models.DenseNet(weights=FINDINGS_MODEL)
        self.model.eval()
        self.pathologies = [p for p in self.model.pathologies]
        self.tb_net = None
        self.tb_version = None
        head_path = WEIGHTS_DIR / "tb_head.joblib"
        if head_path.exists():
            head, self.tb_version = build_head(head_path)
            self.tb_net = TBNet(self.model, head).eval()
        self.load_ms = int((time.time() - t0) * 1000)

    def metrics(self):
        p = WEIGHTS_DIR / "metrics.json"
        return json.loads(p.read_text()) if p.exists() else None

    def analyze(self, img: Image.Image) -> dict:
        timings = {}
        x = preprocess(img)

        t = time.time()
        with torch.no_grad():
            out = self.model(x)[0].cpu().numpy()
        findings = [
            {"name": name, "score": round(float(score), 4)}
            for name, score in zip(self.pathologies, out)
            if name
        ]
        findings.sort(key=lambda f: f["score"], reverse=True)
        timings["findings"] = int((time.time() - t) * 1000)

        t = time.time()
        by_name = {f["name"]: f["score"] for f in findings}
        if self.tb_net is not None:
            with torch.no_grad():
                logit = self.tb_net(x)[0, 0].item()
            tb = {"score": round(float(1 / (1 + np.exp(-logit))), 4), "method": "trained_head"}
        else:
            total = sum(HEURISTIC_WEIGHTS.values())
            score = sum(by_name.get(k, 0.0) * w for k, w in HEURISTIC_WEIGHTS.items()) / total
            tb = {"score": round(float(score), 4), "method": "heuristic"}
        timings["tb"] = int((time.time() - t) * 1000)

        t = time.time()
        heatmap_b64 = self._heatmap(x, img, by_name)
        timings["heatmap"] = int((time.time() - t) * 1000)

        return {
            "findings": findings,
            "tb": tb,
            "heatmap_png_base64": heatmap_b64,
            "timings_ms": timings,
            "model_info": {"findings_model": FINDINGS_MODEL, "tb_head": self.tb_version},
        }

    def _heatmap(self, x: torch.Tensor, img: Image.Image, by_name: dict) -> str:
        if self.tb_net is not None:
            net, layer, target = self.tb_net, self.tb_net.backbone.features.denseblock4, ClassifierOutputTarget(0)
        else:
            idx = self.pathologies.index(max(HEURISTIC_WEIGHTS, key=lambda k: by_name.get(k, 0.0)))
            net, layer, target = self.model, self.model.features.denseblock4, ClassifierOutputTarget(idx)

        with GradCAM(model=net, target_layers=[layer]) as cam:
            grayscale = cam(input_tensor=x.clone().requires_grad_(True), targets=[target])[0]

        # Map the 224 centre-crop back onto the original image geometry.
        w, h = img.size
        side = min(w, h)
        cam_img = Image.fromarray(np.uint8(np.clip(grayscale, 0, 1) * 255)).resize((side, side), Image.BILINEAR)
        full = Image.new("L", (w, h), 0)
        full.paste(cam_img, ((w - side) // 2, (h - side) // 2))
        # Keep the PNG light: cap the long side at 768 px.
        scale = min(1.0, 768 / max(w, h))
        if scale < 1:
            full = full.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.BILINEAR)

        v = np.asarray(full, dtype=np.float32) / 255.0
        rgba = np.zeros((*v.shape, 4), dtype=np.uint8)
        # Clinical heat ramp: amber -> orange -> red, alpha follows intensity.
        rgba[..., 0] = np.uint8(np.clip(200 + 55 * v, 0, 255))
        rgba[..., 1] = np.uint8(np.clip(190 * (1 - v) + 30, 0, 255))
        rgba[..., 2] = np.uint8(np.clip(40 * (1 - v), 0, 255))
        alpha = np.clip((v - 0.25) / 0.75, 0, 1) ** 0.9
        rgba[..., 3] = np.uint8(alpha * 230)
        buf = io.BytesIO()
        Image.fromarray(rgba, "RGBA").save(buf, format="PNG", optimize=True)
        return base64.b64encode(buf.getvalue()).decode("ascii")
