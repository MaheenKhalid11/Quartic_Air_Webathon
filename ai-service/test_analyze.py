"""Run /analyze on a sample image and print a summary.

Usage: python test_analyze.py [image] [--url http://localhost:8000]
"""
import argparse
import json
import os
import urllib.request
import uuid
from pathlib import Path

from dotenv import load_dotenv

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")

ap = argparse.ArgumentParser()
ap.add_argument("image", nargs="?", default=str(HERE.parent / "client" / "public" / "samples" / "sample-tb-1.png"))
ap.add_argument("--url", default="http://localhost:8000")
args = ap.parse_args()

data = Path(args.image).read_bytes()
boundary = uuid.uuid4().hex
body = (
    f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{Path(args.image).name}\"\r\n"
    f"Content-Type: image/png\r\n\r\n"
).encode() + data + f"\r\n--{boundary}--\r\n".encode()
req = urllib.request.Request(
    f"{args.url}/analyze",
    data=body,
    headers={"Content-Type": f"multipart/form-data; boundary={boundary}", "X-Service-Key": os.getenv("SERVICE_KEY", "")},
)
with urllib.request.urlopen(req, timeout=120) as r:
    out = json.loads(r.read())

print("quality:", out["quality"])
if out["quality"]["ok"]:
    print("TB:", out["tb"])
    for f in out["findings"][:5]:
        print(f"  {f['name']:<28} {f['score']:.3f}")
    print("timings (ms):", out["timings_ms"])
    print("heatmap PNG bytes (base64):", len(out["heatmap_png_base64"]))
