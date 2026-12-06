"""Train the TB head on frozen torchxrayvision DenseNet features.

Usage: python train/train_tb_head.py --data data/tb --per-class 700
"""
import argparse
import json
import random
import shutil
import sys
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import torch
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app.model import FINDINGS_MODEL, pooled_features, preprocess  # noqa: E402
import torchxrayvision as xrv  # noqa: E402

SEED = 42


def list_images(folder: Path, n: int):
    files = sorted(p for p in folder.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg"})
    random.Random(SEED).shuffle(files)
    return files[:n]


def extract(model, paths, batch=32):
    feats = []
    with torch.no_grad():
        for i in range(0, len(paths), batch):
            x = torch.cat([preprocess(Image.open(p)) for p in paths[i : i + batch]])
            feats.append(pooled_features(model, x).numpy())
            print(f"  features {min(i + batch, len(paths))}/{len(paths)}", flush=True)
    return np.concatenate(feats)


def evaluate(scaler, clf, X, y):
    p = clf.predict_proba(scaler.transform(X))[:, 1]
    pred = (p >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    return {
        "accuracy": round(float(accuracy_score(y, pred)), 4),
        "roc_auc": round(float(roc_auc_score(y, p)), 4),
        "sensitivity": round(float(tp / (tp + fn)) if tp + fn else 0.0, 4),
        "specificity": round(float(tn / (tn + fp)) if tn + fp else 0.0, 4),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/tb")
    ap.add_argument("--per-class", type=int, default=700)
    ap.add_argument("--samples-dir", default=str(ROOT.parent / "client" / "public" / "samples"))
    args = ap.parse_args()

    data = Path(args.data)
    tb = list_images(data / "Tuberculosis", args.per_class)
    normal = list_images(data / "Normal", args.per_class)
    paths = tb + normal
    labels = np.array([1] * len(tb) + [0] * len(normal))
    print(f"Images: {len(tb)} TB + {len(normal)} normal")

    idx = np.arange(len(paths))
    tr, rest = train_test_split(idx, test_size=0.30, stratify=labels, random_state=SEED)
    va, te = train_test_split(rest, test_size=0.50, stratify=labels[rest], random_state=SEED)

    model = xrv.models.DenseNet(weights=FINDINGS_MODEL).eval()
    print("Extracting features (frozen DenseNet)...")
    X = extract(model, paths)

    scaler = StandardScaler().fit(X[tr])
    best = None
    for C in [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1.0]:
        clf = LogisticRegression(C=C, class_weight="balanced", max_iter=5000).fit(scaler.transform(X[tr]), labels[tr])
        auc = roc_auc_score(labels[va], clf.predict_proba(scaler.transform(X[va]))[:, 1])
        print(f"  C={C}: val AUC {auc:.4f}")
        if best is None or auc > best[0]:
            best = (auc, C, clf)
    _, C, clf = best

    test = evaluate(scaler, clf, X[te], labels[te])
    val = evaluate(scaler, clf, X[va], labels[va])
    print("Test:", test)

    weights = ROOT / "weights"
    weights.mkdir(exist_ok=True)
    joblib.dump({"scaler": scaler, "clf": clf, "version": "logreg-v1"}, weights / "tb_head.joblib")
    metrics = {
        "model": "logreg-v1",
        "backbone": FINDINGS_MODEL,
        "dataset": "Tuberculosis (TB) Chest X-ray Database (Rahman et al., Kaggle)",
        "n": {"train": int(len(tr)), "val": int(len(va)), "test": int(len(te))},
        "per_class": args.per_class,
        "C": C,
        "threshold": 0.5,
        "test": test,
        "val": val,
        "trained_on": date.today().isoformat(),
    }
    (weights / "metrics.json").write_text(json.dumps(metrics, indent=2))

    # Copy 2 TB + 2 normal test-split images as samples.
    out = Path(args.samples_dir)
    out.mkdir(parents=True, exist_ok=True)
    te_tb = [paths[i] for i in te if labels[i] == 1][:2]
    te_n = [paths[i] for i in te if labels[i] == 0][:2]
    manifest = []
    for kind, group in (("tb", te_tb), ("normal", te_n)):
        for j, p in enumerate(group, 1):
            name = f"sample-{kind}-{j}.png"
            img = Image.open(p).convert("L")
            img.thumbnail((1024, 1024))
            img.save(out / name, optimize=True)
            manifest.append({"file": name, "label": kind, "source": p.name})
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("Saved weights, metrics and samples.")


if __name__ == "__main__":
    main()
