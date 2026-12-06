# SeenaScan

Chest X-ray screening suggestions for tuberculosis and 18 other findings, with clear next steps, nearby doctors, doctor second opinions and a patient record. SeenaScan gives a screening suggestion, not a diagnosis.

The full specification is in [docs/SPEC.md](docs/SPEC.md).

## Layout

```
client/       React 18 + Vite + Tailwind (frontend)
server/       Node 20+ / Express / Mongoose (API, the only thing the frontend talks to)
ai-service/   Python 3.11 / FastAPI / torchxrayvision (model service)
docs/         Specification
```

## Local setup (Windows)

Requirements: Git, Node.js 20+, Python 3.11. Copy each `.env.example` to `.env` and fill it in.

### 1. AI service

```powershell
cd ai-service
py -3.11 -m venv .venv
.venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

Train the TB head (needs the Kaggle "Tuberculosis (TB) Chest X-ray Database" unpacked into `ai-service/data/tb/Tuberculosis` and `ai-service/data/tb/Normal`):

```powershell
$env:PYTHONUTF8=1; python train/train_tb_head.py --data data/tb --per-class 700
```

This writes `weights/tb_head.joblib`, `weights/metrics.json` and four test-split samples to `client/public/samples/`. Then run:

```powershell
uvicorn app.main:app --port 8000
python test_analyze.py
```

### 2. API

```powershell
cd server
npm install
npm run seed
npm run dev
```

The seed creates the admin (from `ADMIN_EMAIL` / `ADMIN_PASSWORD`), six clearly labelled sample doctors, and a demo patient with three real analysed scans. Demo accounts use `DEMO_PASSWORD`:

| Role | Email |
|---|---|
| Patient | patient@demo.seenascan.pk |
| Doctor | dr.ayesha@demo.seenascan.pk (and five others) |
| Admin | value of `ADMIN_EMAIL` |

### 3. Web

```powershell
cd client
npm install
npm run dev
```

Open http://localhost:5173.

## Deployment (free tier, no card)

Both the website and the API run on Vercel's free Hobby plan. The model runs inside the API with ONNX Runtime (WebAssembly), so there is no separate model server to host.

1. **Export the model** (only after retraining): `ai-service/.venv/Scripts/python train/export_onnx.py` writes `server/model/` and checks that the ONNX outputs match PyTorch.
2. **API → Vercel**, project root `server`. `server/vercel.json` routes every path to `api/index.js`. Add the variables from `server/.env.example` (leave `AI_SERVICE_URL` empty) and set `CLIENT_URL` to the website URL. In MongoDB Atlas, allow access from anywhere (0.0.0.0/0), because Vercel has no fixed IPs.
3. **Website → Vercel**, project root `client`, framework Vite, env `VITE_API_URL=https://<api-project>.vercel.app/api`.

Live: https://seenascan.vercel.app (API: https://seenascan-api.vercel.app/api/health).

The Python `ai-service` still works for local development or a container host: set `AI_SERVICE_URL` to use it instead of the in-process model.

## Data and credits

TB dataset: Tuberculosis (TB) Chest X-ray Database (Rahman et al., Kaggle). Findings model: TorchXRayVision (Cohen et al.). Maps and places: OpenStreetMap contributors.
