"""Export the findings model + TB head for in-process inference (ONNX).

Outputs (to ../server/model/ by default):
  seenascan.onnx  input  "x" [1,1,224,224]  (torchxrayvision-normalised, centre-cropped)
                  output "findings" [1,18]   calibrated scores, same as model(x)
                  output "features" [1,1024,7,7] relu(features(x)), used for the TB score
                  output "block4" [1,1024,7,7] denseblock4 output, the Grad-CAM layer
  tb_head.json    { "w": [1024], "b": float, "version": str }  scaler folded in
  pathologies.json  list of the 18 finding names in output order
  norm5.json      { "scale": [1024] }  gamma/sqrt(var+eps) of the last batch-norm, for Grad-CAM
  metrics.json    copy of weights/metrics.json

Usage: python train/export_onnx.py [--out ../server/model]
"""
import argparse
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app.model import FINDINGS_MODEL, build_head, preprocess  # noqa: E402
import torchxrayvision as xrv  # noqa: E402
from PIL import Image  # noqa: E402


class Export(nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, x):
        feats = F.relu(self.model.features(x))
        return self.model(x), feats


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT.parent / "server" / "model"))
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    model = xrv.models.DenseNet(weights=FINDINGS_MODEL).eval()
    keep = [i for i, p in enumerate(model.pathologies) if p]
    names = [model.pathologies[i] for i in keep]

    thr = model.op_threshs[keep].clone().float()

    class Wrapped(nn.Module):
        """Same maths as xrv DenseNet.forward + op_norm, written without boolean indexing."""

        def __init__(self, m):
            super().__init__()
            self.m = m
            self.register_buffer("t", thr)
            self.register_buffer("idx", torch.tensor(keep, dtype=torch.long))

        def forward(self, x):
            block4 = self.m.features[:-1](x)  # denseblock4 output (Grad-CAM target layer)
            feats = F.relu(self.m.features.norm5(block4))
            pooled = F.adaptive_avg_pool2d(feats, (1, 1)).flatten(1)
            s = torch.sigmoid(self.m.classifier(pooled)).index_select(1, self.idx)
            t = self.t.unsqueeze(0)
            out = torch.where(s < t, s / (t * 2), 1.0 - (1.0 - s) / ((1.0 - t) * 2))
            return out, feats, block4

    net = Wrapped(model).eval()
    x = torch.zeros(1, 1, 224, 224)
    torch.onnx.export(
        net,
        (x,),
        str(out / "seenascan.onnx"),
        input_names=["x"],
        output_names=["findings", "features", "block4"],
        opset_version=17,
        dynamo=False,
    )

    head, version = build_head(ROOT / "weights" / "tb_head.joblib")
    (out / "tb_head.json").write_text(
        json.dumps({"w": head.weight.detach().numpy()[0].tolist(), "b": float(head.bias.item()), "version": version})
    )
    bn = model.features.norm5
    scale = (bn.weight / torch.sqrt(bn.running_var + bn.eps)).detach().numpy()
    (out / "norm5.json").write_text(json.dumps({"scale": scale.tolist()}))
    (out / "pathologies.json").write_text(json.dumps(names))
    shutil.copy(ROOT / "weights" / "metrics.json", out / "metrics.json")

    # Parity check against PyTorch on the samples.
    import onnxruntime as ort

    sess = ort.InferenceSession(str(out / "seenascan.onnx"), providers=["CPUExecutionProvider"])
    samples = ROOT.parent / "client" / "public" / "samples"
    for p in sorted(samples.glob("sample-*.png")):
        if "heatmap" in p.name:
            continue
        t = preprocess(Image.open(p))
        with torch.no_grad():
            ref_f = model(t)[0].numpy()[keep]
            ref_tb = torch.sigmoid(head(F.adaptive_avg_pool2d(F.relu(model.features(t)), 1).flatten(1)))[0, 0].item()
        f, feats, _ = sess.run(None, {"x": t.numpy()})
        tb = 1 / (1 + np.exp(-(feats[0].mean(axis=(1, 2)) @ head.weight.detach().numpy()[0] + head.bias.item())))
        print(f"{p.name}: max|findings diff|={np.abs(f[0] - ref_f).max():.2e}  tb torch={ref_tb:.4f} onnx={tb:.4f}")
    print(f"Wrote {out} ({(out / 'seenascan.onnx').stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
