# SeenaScan

Chest X-ray screening suggestions for TB and 18 other findings, with nearby doctors and a patient record. SeenaScan gives a screening suggestion, not a diagnosis.

The full specification is in [docs/SPEC.md](docs/SPEC.md).

## Layout

```
client/       React + Vite frontend
server/       Node/Express API
ai-service/   Python FastAPI model service
docs/         Specification
```

## Local setup (Windows)

Requirements: Git, Node.js 20+, Python 3.11.

```powershell
cd ai-service
py -3.11 -m venv .venv
.venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

The TB dataset goes in `ai-service/data/tb/` (folders `Tuberculosis/` and `Normal/`). It is not committed.
