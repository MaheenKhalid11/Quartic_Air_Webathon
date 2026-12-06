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

## Deployment

Order: AI service, then API, then frontend.

1. **AI service → Hugging Face Spaces.** New Space, SDK Docker, CPU basic. Push the contents of `ai-service/` (Dockerfile, `app/`, `weights/`, `requirements.txt`). Add the secret `SERVICE_KEY`. Check `https://<user>-<space>.hf.space/health`. Free Spaces sleep, so open `/health` a few minutes before a demo.
2. **API → Render.** New Web Service from this repo, root directory `server`, build `npm install`, start `node src/index.js`. Add every variable from `server/.env.example`, with `AI_SERVICE_URL` set to the Space URL and `CLIENT_URL` set to the Vercel URL. Run `npm run seed` once from the Render shell.
3. **Frontend → Vercel.** Import this repo, root directory `client`, framework Vite, env `VITE_API_URL=https://<render-app>.onrender.com/api`. `client/vercel.json` handles SPA routing.
4. Update `CLIENT_URL` on Render to the final Vercel domain and redeploy.

## Data and credits

TB dataset: Tuberculosis (TB) Chest X-ray Database (Rahman et al., Kaggle). Findings model: TorchXRayVision (Cohen et al.). Maps and places: OpenStreetMap contributors.
