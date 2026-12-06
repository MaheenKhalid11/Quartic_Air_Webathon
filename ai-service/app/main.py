import asyncio
import os
import time
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from .model import FINDINGS_MODEL, Analyzer  # noqa: E402
from .quality import check_quality, load_image  # noqa: E402

SERVICE_KEY = os.getenv("SERVICE_KEY", "")
MAX_BYTES = 10 * 1024 * 1024

app = FastAPI(title="SeenaScan AI service", version="1.0.0", docs_url=None, redoc_url=None)
analyzer: Analyzer | None = None


@app.on_event("startup")
def _load():
    global analyzer
    analyzer = Analyzer()
    print(f"Models loaded in {analyzer.load_ms} ms (tb head: {analyzer.tb_version})")


@app.get("/health")
def health():
    return {
        "ok": analyzer is not None,
        "models": {"findings": FINDINGS_MODEL, "tbHead": analyzer.tb_version if analyzer else None},
    }


@app.get("/metrics")
def metrics():
    m = analyzer.metrics() if analyzer else None
    return m or {"available": False}


@app.post("/analyze")
async def analyze(file: UploadFile = File(...), x_service_key: str | None = Header(default=None)):
    if SERVICE_KEY and x_service_key != SERVICE_KEY:
        raise HTTPException(status_code=401, detail="Invalid service key")
    if analyzer is None:
        raise HTTPException(status_code=503, detail="Model is still loading")

    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="File larger than 10 MB")

    t = time.time()
    img, err = load_image(data)
    if err:
        q = {"ok": False, "warnings": [], "reasons": [err]}
        return JSONResponse({"quality": q, "timings_ms": {"quality": int((time.time() - t) * 1000)}})
    quality = check_quality(img)
    q_ms = int((time.time() - t) * 1000)
    if not quality["ok"]:
        return {"quality": quality, "timings_ms": {"quality": q_ms}}

    result = await asyncio.to_thread(analyzer.analyze, img)
    result["quality"] = quality
    result["timings_ms"] = {"quality": q_ms, **result["timings_ms"]}
    return result
