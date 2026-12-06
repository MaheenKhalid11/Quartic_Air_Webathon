# SeenaScan — Complete Build Specification

> **For Claude Code:** This is the single source of truth for the project. Read it fully before writing code. Build in the phase order given in Section 14. Every feature listed must work end to end with real data (no hard-coded fake results, no placeholder buttons). When in doubt, choose the simpler implementation that works reliably in a live demo.

---

## 0. Product summary

**SeenaScan** is a web app where a person (or a clinic on their behalf) uploads a **chest X-ray** with basic patient details and symptoms. A **pretrained AI model** analyses the X-ray, estimates **TB likelihood** and 18 other chest findings, shows a **heatmap** of where the model looked, and produces a **plain-language suggestion report** (English + Urdu). The app then **suggests nearby doctors and facilities** (chest specialists, TB centres, hospitals) on a map, lets the user **share the report with a registered doctor**, and **keeps a full record history** so scans can be compared over time.

**Positioning (must appear throughout the UI):** SeenaScan gives a **screening suggestion, not a diagnosis.** Every result tells the user to consult a qualified doctor.

**Target market:** Pakistan. TB: ~670,000 cases in 2024 (WHO Global TB Report 2025), ~140 deaths/day. Radiologist shortage. Urdu support matters.

**One-line founder answers (use on landing page "Why" section):**
- Customer: patients, families and small clinics/X-ray centres without an on-site radiologist.
- Problem: chest X-rays wait hours or days to be read; TB suspects go home untested.
- Value: instant AI screening suggestion, clear next steps, the right nearby doctor, and a record that follows the patient.

---

## 1. Tech stack (fixed — do not substitute)

| Layer | Choice |
|---|---|
| Frontend | **React 18 + Vite**, React Router, TanStack Query, Tailwind CSS, Framer Motion (subtle only), react-leaflet + Leaflet, react-zoom-pan-pinch, react-hook-form + zod, i18next (en/ur), sonner (toasts), Phosphor Icons (`@phosphor-icons/react`) |
| Backend | **Node.js 20 + Express**, Mongoose, JSON Web Tokens (bearer token), bcryptjs, multer (memory storage), axios, form-data, zod, helmet, cors, express-rate-limit, morgan |
| Database | **MongoDB Atlas** (free M0 cluster) |
| Image storage | **Cloudinary** (free tier) — original X-rays and heatmap PNGs |
| AI service | **Python 3.11 + FastAPI + Uvicorn**, PyTorch (CPU), **torchxrayvision**, pytorch-grad-cam, scikit-learn, scikit-image, Pillow, numpy, joblib |
| LLM (report wording only) | **Google Gemini API** (`@google/genai`, model `gemini-2.0-flash` or newer free-tier model). **Optional** — a template fallback must produce a complete report when no key is set |
| Maps / nearby | **OpenStreetMap**: Leaflet tiles, **Overpass API** (nearby facilities), **Nominatim** (city → coordinates) — free, no API key |
| Deployment | Frontend → **Vercel**; Node API → **Render** (web service); AI service → **Hugging Face Spaces** (Docker, CPU basic); DB → MongoDB Atlas |

MERN = MongoDB + Express + React + Node. The AI model runs in a separate Python microservice because the model is PyTorch; the Node API is the only thing the frontend talks to.

---

## 2. Architecture

```
[React app (Vercel)]
        │  HTTPS, Bearer JWT
        ▼
[Node/Express API (Render)] ──► MongoDB Atlas (users, profiles, scans, doctors, consults, notifications)
        │            │
        │            └──► Cloudinary (X-ray + heatmap images)
        │
        ├──► [Python AI service (HF Spaces)]  POST /analyze  → findings, TB probability, heatmap, quality
        ├──► Gemini API (optional)            → plain-language EN + UR report text
        └──► Overpass / Nominatim (OSM)       → nearby facilities (cached in Mongo for 24h)
```

### Repository layout (monorepo)

```
seenascan/
├── CLAUDE.md                # short pointer: "Read docs/SPEC.md"
├── docs/SPEC.md             # this document
├── client/                  # React + Vite
├── server/                  # Express API
├── ai-service/              # FastAPI + model
│   ├── app/main.py
│   ├── app/model.py         # loading, preprocessing, inference, Grad-CAM
│   ├── app/quality.py       # image quality / "is this a chest X-ray" checks
│   ├── train/train_tb_head.py
│   ├── weights/tb_head.joblib   # produced by training script (committed, small)
│   ├── weights/metrics.json     # accuracy, AUC, sensitivity, specificity
│   ├── requirements.txt
│   └── Dockerfile
└── README.md                # setup + deploy steps
```

---

## 3. Design direction — must NOT look AI-generated

The product should feel like a **calm, trustworthy clinical tool designed by a small independent studio** — closer to a well-made hospital information system or a medical journal than a startup template.

### Hard rules — never use
- Purple/indigo/violet anywhere. No gradient backgrounds, gradient text, gradient buttons.
- Glassmorphism, blurred blobs, glowing borders, neon, "aurora" backgrounds.
- Sparkle ✨, robot, brain, magic-wand or "AI" chip icons. No emoji in UI.
- Copy like "AI-powered", "Revolutionary", "Unlock", "Supercharge", "Seamless", "Harness the power".
- Centered hero with a floating 3D mockup. Generic 3-card "Features" rows with icons in pastel circles.
- Any "Generated by", "Built with Claude/AI", "Powered by" badge, watermark or footer credit. **No AI-tool attribution anywhere in the UI, code comments, meta tags or README.**
- Default Tailwind look (gray-50 page + white rounded-2xl cards + shadow-lg everywhere).

### Visual language
- **Two surfaces:** a light, paper-like app surface, and a **dark "lightbox"** panel used only for viewing X-rays (like a radiologist's viewing box).
- **Layout:** strong left-aligned grid, generous whitespace, thin 1px rules to separate sections instead of heavy cards. Cards only where content is a discrete object (a scan, a doctor). Corner radius small: 6px (inputs, buttons), 10px max (cards).
- **Shadows:** almost none. Use borders `1px solid var(--line)`.

### Tokens

```
--paper:        #F5F3EE   (page background, warm off-white)
--surface:      #FFFFFF   (cards, inputs)
--ink:          #16191C   (primary text)
--ink-2:        #4A5056   (secondary text)
--ink-3:        #8A9096   (muted, captions)
--line:         #E2DED5   (borders, rules)
--lightbox:     #0E1113   (X-ray viewer background)
--lightbox-2:   #1A1F23   (viewer panels)
--accent:       #1F5F4A   (deep clinical green — primary buttons, links, focus)
--accent-ink:   #FFFFFF
--risk-high:    #B42318   (high suspicion)
--risk-mid:     #B7791F   (moderate)
--risk-low:     #2F6B3F   (low)
--focus-ring:   0 0 0 3px rgba(31,95,74,.25)
```

### Typography
- Display / headings: **"Newsreader"** (serif, Google Fonts) — weights 500/600. Used for page titles and large numerals only.
- UI / body: **"IBM Plex Sans"** — 400/500/600.
- Data, probabilities, IDs, timestamps: **"IBM Plex Mono"** — 400/500.
- Urdu: **"Noto Nastaliq Urdu"** — loaded only when language = ur; set `dir="rtl"` on the html element in Urdu mode and mirror layout with Tailwind `rtl:` variants.
- Scale: 12 / 14 / 16 / 20 / 28 / 40 / 56. Body 16px, line-height 1.55.

### Tone of copy
Plain, short, clinical, kind. Example: "This X-ray shows patterns sometimes seen in tuberculosis. This is not a diagnosis. Please see a chest specialist within the next few days." Never alarmist, never jokey.

### Motion
Subtle and purposeful: 150–250ms ease-out fades/slides, the analysis stage timeline, the risk gauge filling once. Respect `prefers-reduced-motion`.

### Accessibility
WCAG AA contrast, full keyboard navigation, visible focus rings, labels on every input, alt text on images, risk communicated by text + icon, never color alone. Mobile-first: everything works at 360px width; camera capture on mobile.

---

## 4. User roles

| Role | How created | Can do |
|---|---|---|
| **Guest** | No account | Run one analysis, see the result, see nearby doctors. Result is not saved; prompt to create account to save. |
| **Patient / user** (default) | Sign up | Everything below in Sections 5–9; manage family profiles; full history; share with doctors |
| **Doctor** | Sign up as doctor + PMDC registration number + specialty + clinic location → status `pending` until admin approves | Appears in "Doctors on SeenaScan"; receives shared reports; writes opinions; manages availability |
| **Admin** | Seeded via script / env | Approve doctors, view platform stats, manage doctor directory, view model metrics |

---

## 5. Pages and features (every item must work)

### 5.1 Public landing page `/`
- Top bar: wordmark "SeenaScan" (text, Newsreader), links: How it works, Find a doctor, For doctors, Sign in, primary button "Check an X-ray".
- Hero (left-aligned, two columns on desktop): headline e.g. "A second look at your chest X-ray, in under a minute." Sub-copy explaining it is a screening suggestion. Buttons: "Check an X-ray" and "Try a sample". Right column: a real sample X-ray in the dark lightbox with the heatmap fading in and a small result strip — built from a real precomputed sample result, not an illustration.
- "The problem" section with large serif numerals: 670,000 TB cases (2024), 140 deaths a day, many cases never diagnosed. Cite "WHO Global TB Report 2025" in small caption text.
- "How it works": 4 numbered steps in a horizontal timeline (Details → Upload → Analysis → Report and doctors).
- "What it checks": TB likelihood + list of the 18 findings in a two-column typographic list (not icon cards).
- "For doctors" strip: receive shared reports, add your opinion, get found by patients nearby.
- Honest limitations block: "What SeenaScan is not" — not a diagnosis, trained mostly on non-Pakistani data, needs a frontal chest X-ray.
- Footer: About the model, Privacy, Terms, Contact. No AI credits.

### 5.2 Auth `/signin`, `/signup`, `/signup/doctor`
- Email + password (min 8 chars), name, phone (optional, Pakistan format +92 validation), city.
- Doctor signup adds: PMDC number, specialty (Pulmonologist / Chest specialist, Radiologist, General physician, Infectious disease, Other), clinic name, clinic address, clinic location (pick on map or "use my location"), consultation fee (optional), phone/WhatsApp.
- Password hashing with bcrypt. JWT (7 days) returned in response body; stored in localStorage; sent as `Authorization: Bearer`. Logout clears it. Protected routes redirect to sign in and return afterwards.
- Inline validation errors, show/hide password, loading states.

### 5.3 New analysis wizard `/scan/new` (core flow)
A 3-step wizard with a progress rail at the top (step names clickable to go back). State persists in sessionStorage so a refresh does not lose data.

**Step 1 — Who is this for?**
- Logged in: choose an existing profile (self / family member chips) or "Add family member" inline.
- Fields: full name, age (years, 1–110), sex (Male / Female / Other), city, weight (kg, optional).
- **Symptoms** (toggle chips, each with a duration select where relevant): Cough (with duration: <2 weeks / 2–4 weeks / >4 weeks), Fever, Night sweats, Unexplained weight loss, Coughing blood, Chest pain, Shortness of breath, Fatigue.
- **Risk factors** (checkboxes): Close contact with a TB patient, Previous TB treatment, Diabetes, Smoker, Weakened immunity (HIV, steroids, chemotherapy), None.
- Optional free-text note.

**Step 2 — Upload the X-ray**
- Large drag-and-drop zone + "Choose file" + on mobile "Take photo" (`<input accept="image/*" capture="environment">`).
- Accept JPG, PNG, WEBP up to 10 MB. (DICOM: show "Coming soon — export as JPG/PNG from your X-ray viewer".)
- After selection: preview in the dark lightbox with **rotate 90°**, **crop** (simple drag box) and **reset**. Client-side checks with friendly messages: too small (<300 px shortest side), very dark/very bright, appears to be a color photo (warn: "This looks like a color photo. Photograph the film flat, in good light, filling the frame.").
- "Use a sample X-ray" picker with 4 samples (2 TB-positive, 2 normal) from the test split — labeled "Sample".
- Tips panel: how to photograph a film properly (flat, no glare, whole chest visible).

**Step 3 — Review and consent**
- Summary of details + thumbnail. Edit links per section.
- Required checkbox: "I understand SeenaScan gives a screening suggestion, not a medical diagnosis."
- Optional checkbox: "Allow my anonymised scan to help improve the model." (stored as `consentResearch`).
- Button "Run analysis".

### 5.4 Analysis in progress `/scan/:id/analyzing`
- Full-width dark lightbox with the uploaded image and a vertical **stage timeline** that updates from real backend status (poll `GET /api/scans/:id/status` every 800 ms):
  1. Uploading image
  2. Checking image quality
  3. Reading chest findings (18-finding model)
  4. Estimating TB likelihood
  5. Generating heatmap
  6. Writing your report
- Each stage shows a check and elapsed time in mono. On failure show the exact stage, a human message, and "Try again" / "Upload a different image".
- If quality check fails (not a chest X-ray / unreadable) stop and explain why with guidance; do not show a fake result.

### 5.5 Result / report page `/scan/:id` (most important screen)
Two-column layout on desktop (viewer left 60%, report right 40%); stacked on mobile.

**Left: X-ray viewer (dark lightbox)**
- Zoom (wheel/pinch, + / − buttons, fit), pan (drag).
- **Heatmap overlay toggle** and **opacity slider** (0–100%).
- **Brightness and contrast sliders** (CSS filters) and "Invert" toggle (radiologists use it).
- "Compare with previous scan" (if the profile has an earlier scan): before/after split slider.
- Keyboard: `H` heatmap, `I` invert, `+`/`−` zoom, `0` reset. Shortcut hint in a small "?" popover.

**Right: report**
- Header: profile name, age/sex, scan date (mono), scan ID (mono, short).
- **Suggestion level card** — one of: `Low suspicion`, `Moderate — see a doctor`, `High — see a chest specialist soon`. Colored left border + icon + text. Includes the one-sentence plain-language summary.
- **TB likelihood**: semicircle gauge with the % (mono) and a caption explaining what the number means ("model score, not a probability of disease").
- **Symptom screen**: which WHO TB screening symptoms were reported, and the symptom score.
- **Other findings**: horizontal bars for all 18 findings sorted by score, top 5 shown, "Show all 18" expander. Each row has an info popover with a one-line plain explanation (e.g. "Effusion — fluid around the lungs"). Findings ≥ 0.60 labeled "Notable".
- **What to do next**: 3–5 concrete steps generated by rules (Section 7.4) — e.g. "Get a sputum test (GeneXpert) — it is free at government TB centres."
- **Doctors near you** preview (top 3 from Section 5.6) with "See all on map".
- Actions: **Download PDF report**, **Share with a doctor**, **Copy share link** (read-only public link with random token, revocable), **Language EN / اردو** toggle (switches report text instantly), **Delete scan**.
- **Doctor opinions** section (appears when a doctor has responded) — doctor name, specialty, verified badge, agree/disagree with AI, note, date.
- "About this result" collapsible: model names and versions, inference time, the model's test metrics from `metrics.json`, limitations.
- Permanent disclaimer line at the bottom of the report.

### 5.6 Find doctors `/doctors` (also embedded on result page)
- Location: browser geolocation ("Use my location") or city search (Nominatim; Pakistan-biased `countrycodes=pk`). Remember last location.
- **Split view:** list on left, Leaflet map on right; hovering a list item highlights its marker and vice versa; clicking a marker scrolls the list.
- Two sources, merged and sorted by distance:
  1. **Doctors on SeenaScan** (approved doctor accounts) — shown first with a "On SeenaScan" label, specialty, fee, distance, "Send my report" button.
  2. **Nearby facilities from OpenStreetMap** — hospitals, clinics, doctors (`amenity=hospital|clinic|doctors`, `healthcare=*`), prioritising those tagged with pulmonology / tuberculosis / chest where available. Show name, type, distance, address if tagged, phone if tagged.
- Filters: type (Chest specialist / TB centre / Hospital / Clinic / Radiology), radius (2 / 5 / 10 / 25 km), "On SeenaScan only".
- Each item: **Directions** (opens Google Maps directions URL with lat/lng), **Call** (`tel:` if phone known), **WhatsApp** for platform doctors.
- When opened from a High result, default filter = Chest specialist + TB centre.
- Empty state: widen radius button.

### 5.7 Share with a doctor (collaboration)
- From result page → modal: choose a platform doctor (search by name/specialty/city, or pick from nearby list), add a message, confirm. Creates a **Consult** with status `sent`.
- Doctor receives an in-app notification and sees it in their inbox.
- Patient sees status: Sent → Viewed → Responded.
- Doctor response appears on the result page and triggers a notification to the patient.

### 5.8 Patient dashboard `/app`
- Left sidebar navigation (collapses to bottom tab bar on mobile): Overview, Scans, Profiles, Doctors, Shared, Settings.
- **Overview:** greeting, "New analysis" primary button, last scan card with suggestion level, pending doctor replies, quick stats (total scans, last scan date).
- **Scans** `/app/scans`: table/list with thumbnail, profile, date, suggestion level, TB score, doctor-reviewed badge. Search, filter by profile / level / date range, sort. Bulk delete.
- **Timeline per profile** `/app/profiles/:id`: chronological scans with a small line chart of TB score over time and side-by-side compare picker.
- **Profiles:** add / edit / delete family members (name, relation, age, sex).
- **Shared:** list of consults with status.
- **Settings:** name, phone, city, language preference, change password, delete account (with confirmation; deletes all data and Cloudinary images).
- Notification bell in top bar with unread count and dropdown (mark all read).

### 5.9 Doctor workspace `/doctor`
- Shown only to approved doctors (pending doctors see a "Verification pending" page).
- **Inbox:** shared cases sorted by suggestion level (High first) then date; unread bold.
- **Case review screen:** the same viewer + AI report (read-only), patient details and symptoms, then a response form: "Do you agree with the AI suggestion?" (Agree / Partly / Disagree), recommended action (Sputum test, CT scan, Clinic visit, No action, Other), note (required), "Send to patient". Marks consult `responded`.
- **Profile:** edit clinic details, location, fee, availability text, toggle "Accepting shared reports".
- **Stats:** cases received, responded, average response time, agreement rate with AI.

### 5.10 Admin `/admin`
- Pending doctors list with PMDC number → Approve / Reject (with reason).
- Platform stats: users, scans (per day chart), suggestion level distribution, consults, AI–doctor agreement rate.
- Model panel: current model versions and `metrics.json` values; AI service health status (calls `/health`).

### 5.11 Public share page `/r/:token`
- Read-only report + viewer (no patient phone/email), disclaimer, "Find a doctor near you" button. Shows "Link revoked" if revoked.

### 5.12 Printable PDF report `/scan/:id/print`
- A print-optimised route (A4, `@media print`), opened in a new tab and auto-calling `window.print()` so the user saves as PDF. This handles Urdu fonts correctly.
- Contents: header with SeenaScan wordmark and scan ID, patient details, X-ray thumbnail + heatmap thumbnail side by side, suggestion level, TB score, findings table, symptoms, next steps, doctor opinion (if any), QR code linking to the share page (use `qrcode` npm package), disclaimer.

### 5.13 About the model `/about-model`
- Plain explanation of the pipeline, datasets used, test metrics (from the AI service), limitations, and how doctor feedback will be used to improve the model.

### 5.14 Global UX requirements
- Every async action has loading, success and error states (skeletons for lists, spinners only inside buttons).
- Toasts for success/failure. Confirm dialogs for destructive actions.
- 404 and error boundary pages in the same design language.
- Language switch (EN/اردو) in the top bar, persisted; all UI strings via i18next (provide full `en.json` and `ur.json`).

---

## 6. Data models (Mongoose)

```
User {
  name, email (unique, lowercase), passwordHash, phone, city,
  role: 'patient' | 'doctor' | 'admin',
  language: 'en' | 'ur',
  createdAt
}

Profile {            // a person whose X-rays are analysed (self or family)
  owner: ref User, name, relation: 'self'|'parent'|'child'|'spouse'|'sibling'|'other',
  age, sex: 'male'|'female'|'other', city, weightKg, createdAt
}

Scan {
  owner: ref User (null for guest), profile: ref Profile (null for guest),
  patientSnapshot: { name, age, sex, city, weightKg },     // copy at time of scan
  symptoms: { cough: { present, duration }, fever, nightSweats, weightLoss,
              hemoptysis, chestPain, breathlessness, fatigue },
  riskFactors: { tbContact, previousTb, diabetes, smoker, immunocompromised },
  note,
  image: { url, publicId, width, height },
  heatmap: { url, publicId },
  status: 'uploaded'|'quality'|'findings'|'tb'|'heatmap'|'report'|'done'|'failed',
  stageTimings: { quality, findings, tb, heatmap, report },   // ms
  error: { stage, message },
  quality: { ok, warnings: [String], reasons: [String] },
  findings: [{ name, score }],                               // 18 items
  tb: { score, method: 'trained_head'|'heuristic' },
  symptomScore,                                              // 0–1
  combinedScore,                                             // 0–1
  level: 'low'|'moderate'|'high',
  report: { en: { summary, nextSteps: [String] }, ur: { summary, nextSteps: [String] }, source: 'llm'|'template' },
  modelInfo: { findingsModel, tbHead, inferenceMs },
  share: { token, active, createdAt },
  consentResearch: Boolean,
  createdAt
}

DoctorProfile {
  user: ref User, pmdcNumber, specialty, clinicName, clinicAddress,
  location: { type: 'Point', coordinates: [lng, lat] },     // 2dsphere index
  fee, phone, whatsapp, availability, acceptingShares: Boolean,
  status: 'pending'|'approved'|'rejected', rejectionReason, approvedAt
}

Consult {
  scan: ref Scan, patient: ref User, doctor: ref DoctorProfile,
  message, status: 'sent'|'viewed'|'responded',
  response: { agreement: 'agree'|'partly'|'disagree', action, note, respondedAt },
  createdAt
}

Notification { user: ref User, type, title, body, link, read: Boolean, createdAt }

FacilityCache { key (rounded lat,lng,radius), results: [Object], fetchedAt }  // TTL index 24h
```

---

## 7. AI service (Python / FastAPI)

### 7.1 Endpoints
- `GET /health` → `{ ok: true, models: { findings: "densenet121-res224-all", tbHead: "<version or null>" } }`
- `GET /metrics` → contents of `weights/metrics.json`
- `POST /analyze` (multipart `file`) → 
```json
{
  "quality": { "ok": true, "warnings": [], "reasons": [] },
  "findings": [{ "name": "Consolidation", "score": 0.41 }, "... 18 items"],
  "tb": { "score": 0.83, "method": "trained_head" },
  "heatmap_png_base64": "...",
  "timings_ms": { "quality": 12, "findings": 410, "tb": 3, "heatmap": 520 },
  "model_info": { "findings_model": "densenet121-res224-all", "tb_head": "logreg-v1" }
}
```
- Protect `/analyze` with a shared secret header `X-Service-Key` (env `SERVICE_KEY`) so only the Node API can call it.

### 7.2 Pipeline (`app/model.py`)
1. **Load once at startup:** `xrv.models.DenseNet(weights="densenet121-res224-all")`, `eval()`, CPU. Load `weights/tb_head.joblib` if present.
2. **Preprocess** exactly as torchxrayvision expects: read image → convert to grayscale float → `xrv.datasets.normalize(img, 255)` → add channel dim → `XRayCenterCrop()` → `XRayResizer(224)` → tensor `[1,1,224,224]`.
3. **Findings:** forward pass → map `model.pathologies` to scores; drop empty-string pathologies; return 18 named findings.
4. **TB score (trained head):** get 1024-d pooled features (`model.features(x)` → ReLU → adaptive avg pool → flatten). Apply TB head. Implement the head as a **`torch.nn.Linear(1024, 1)`** whose weights are copied from the scikit-learn LogisticRegression `coef_` and `intercept_` (and the StandardScaler folded into it, or apply the scaler as torch ops) so Grad-CAM gradients flow through it.
5. **TB score fallback (heuristic)** if `tb_head.joblib` is missing: weighted mean of Consolidation, Infiltration, Fibrosis, Effusion, Lung Opacity, Pleural_Thickening, Lung Lesion; set `method: "heuristic"` and the UI shows "Heuristic estimate (TB model not loaded)".
6. **Heatmap:** pytorch-grad-cam `GradCAM` with target layer `model.features.denseblock4` (or `model.features.norm5`) on the TB head output; colormap overlay on the 224 crop, resized back to the original aspect; return PNG (base64). Overlay must be a transparent-background heatmap PNG (alpha by intensity) so the frontend can control opacity over the original image.
7. Run inference in a thread pool; total target < 3 s on CPU.

### 7.3 Quality checks (`app/quality.py`)
Return `ok=false` with reasons for: unreadable file, shortest side < 224 px, near-uniform image (std < 8), extremely dark/bright (mean < 20 or > 235). Warnings (still ok): strong color saturation (likely a photo of a screen/film — mean HSV saturation > 0.25), very low contrast. Optional stronger check if time permits: torchxrayvision autoencoder reconstruction error as an out-of-distribution score ("this may not be a chest X-ray").

### 7.4 Triage rules (implemented in Node, configurable in `server/config/triage.js`)
- **Symptom score** (0–1): cough ≥ 2 weeks 0.30, coughing blood 0.20, night sweats 0.15, weight loss 0.15, fever 0.10, TB contact 0.10 (cap at 1.0). Previous TB adds 0.05; diabetes / immunocompromised add 0.05 each (cap 1.0).
- **Combined score** = 0.75 × TB score + 0.25 × symptom score.
- **Level:** `high` if combined ≥ 0.60 or TB score ≥ 0.70; `moderate` if combined ≥ 0.35, or any non-TB finding ≥ 0.60, or symptom score ≥ 0.45; else `low`.
- **Next steps** chosen from a rule table by level, symptoms and notable findings (e.g. high → "See a chest specialist within 2–3 days", "Ask for a sputum GeneXpert test — free at government TB centres", "Until tested, cover your mouth when coughing and keep rooms ventilated"; effusion notable → "Mention fluid around the lungs (effusion) to your doctor"; low with symptoms → "Your X-ray looks low-risk, but symptoms lasting over 2 weeks still need a doctor's check").
- Show in "About this result" that thresholds are for screening support and are not clinically validated.

### 7.5 Training the TB head (`train/train_tb_head.py`)
- Dataset: **Tuberculosis (TB) Chest X-ray Database** (Kaggle, Rahman et al. — 3,500 TB + 3,500 normal). For speed use a balanced subset (e.g. 700 TB + 700 normal); script argument `--per-class`.
- Steps: split 70/15/15 (stratified, fixed seed) → preprocess as in 7.2 → extract 1024-d features with the frozen DenseNet (batch, `torch.no_grad()`) → StandardScaler + LogisticRegression (`class_weight="balanced"`, C tuned on validation) → evaluate on test: accuracy, ROC-AUC, sensitivity, specificity at threshold 0.5 → save `weights/tb_head.joblib` and `weights/metrics.json` (include dataset name, n per split, date).
- Copy 2 TB + 2 normal **test-split** images to `client/public/samples/` (respect dataset licence; credit the dataset on the About the model page).
- Must run on a laptop CPU in ~10–20 minutes for the subset.

### 7.6 Dockerfile (for Hugging Face Spaces)
- `python:3.11-slim`; install CPU torch from `https://download.pytorch.org/whl/cpu`; `pip install -r requirements.txt`; **pre-download torchxrayvision weights during build** (run a tiny script that instantiates the model) so cold start is fast; expose **7860**; `CMD uvicorn app.main:app --host 0.0.0.0 --port 7860`.

---

## 8. Node API (Express)

All routes under `/api`. Validate bodies with zod. Consistent error shape `{ error: { code, message } }`.

| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | /auth/signup | — | Create patient |
| POST | /auth/signup-doctor | — | Create doctor user + pending DoctorProfile |
| POST | /auth/signin | — | Return JWT + user |
| GET | /auth/me | user | Current user (+ doctor profile) |
| PATCH | /users/me | user | Update settings |
| PATCH | /users/me/password | user | Change password |
| DELETE | /users/me | user | Delete account + all data + Cloudinary assets |
| GET/POST | /profiles | user | List / create family profiles |
| PATCH/DELETE | /profiles/:id | owner | Edit / delete |
| POST | /scans | optional | multipart: image + JSON details → create Scan, start async analysis, return `{ id }` |
| GET | /scans/:id/status | owner/guest-token | Status + stage timings |
| GET | /scans/:id | owner/doctor-with-consult | Full scan |
| GET | /scans | user | List with filters `profile, level, from, to, q, sort, page` |
| DELETE | /scans/:id | owner | Delete scan + images |
| POST | /scans/:id/share | owner | Create/activate public share token |
| DELETE | /scans/:id/share | owner | Revoke |
| GET | /public/report/:token | — | Read-only public report |
| GET | /doctors/nearby?lat&lng&radius&type | — | Approved platform doctors (`$geoNear`) + OSM facilities (cached), merged by distance |
| GET | /doctors/search?q&city&specialty | — | Platform doctors |
| GET | /geocode?q= | — | Proxy to Nominatim (set User-Agent, cache, max 1 req/s) |
| POST | /consults | user | Share scan with doctor |
| GET | /consults | user/doctor | Patient: sent; Doctor: inbox |
| PATCH | /consults/:id/viewed | doctor | Mark viewed |
| POST | /consults/:id/respond | doctor | Submit opinion → notify patient |
| GET | /notifications | user | List |
| PATCH | /notifications/read-all | user | Mark read |
| GET | /admin/doctors?status=pending | admin | Pending doctors |
| PATCH | /admin/doctors/:id | admin | Approve/reject |
| GET | /admin/stats | admin | Platform stats |
| GET | /system/ai-health | admin | Proxy AI `/health` + `/metrics` |
| GET | /health | — | API health |

**Guest scans:** `POST /scans` without auth returns `{ id, guestToken }`; the client keeps `guestToken` in sessionStorage and sends it as `X-Guest-Token` to read status/result. Guest scans auto-delete after 24h (TTL index on a `guestExpiresAt` field).

**Analysis job (in `server/services/analysis.js`):** after the upload responds, run asynchronously:
1. status `quality` → upload original to Cloudinary (folder `seenascan/xrays`).
2. Call AI `/analyze` with the image buffer (timeout 60 s, one retry). Update status through `findings` → `tb` → `heatmap` using returned timings.
3. Upload heatmap PNG to Cloudinary (`seenascan/heatmaps`).
4. Compute symptom score, combined score, level, next steps (Section 7.4).
5. status `report` → generate report text: if `GEMINI_API_KEY` set, send a **structured JSON** prompt (findings, scores, level, symptoms, next steps) asking for a calm 2–3 sentence summary in English and Urdu that never states a diagnosis; validate output JSON; else fill templates (EN + UR templates per level). Timeout 10 s → fallback to template.
6. status `done`. On any error: status `failed` with `error.stage` and a human message.

**Security:** helmet, CORS restricted to `CLIENT_URL`, rate limit (auth 20/15min, scans 30/hour per IP), multer file filter + 10 MB limit, owner checks on every resource, never return passwordHash, sanitize filenames, random 24-byte share tokens.

**Seed script** `npm run seed`: admin user (from env), 6 **sample** approved doctor accounts spread across Islamabad, Rawalpindi, Lahore, Karachi with realistic-looking but clearly fictional names and a "Sample doctor (demo)" label in their availability text, plus 3 demo patient scans so the dashboard is not empty. Never present seeded doctors as real people.

---

## 9. Environment variables

**server/.env**
```
PORT=5000
MONGODB_URI=mongodb+srv://...
JWT_SECRET=<long random string>
CLIENT_URL=http://localhost:5173
AI_SERVICE_URL=http://localhost:8000
AI_SERVICE_KEY=<shared secret>
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
GEMINI_API_KEY=            # optional
ADMIN_EMAIL=admin@seenascan.pk
ADMIN_PASSWORD=<strong password>
NOMINATIM_USER_AGENT=SeenaScan/1.0 (your-email@example.com)
```
**client/.env**
```
VITE_API_URL=http://localhost:5000/api
```
**ai-service/.env**
```
SERVICE_KEY=<same shared secret>
```
Provide `.env.example` files for all three. Never commit real `.env` files.

---

## 10. Setting up your PC (Windows instructions; macOS/Linux equivalents in brackets)

Install in this order:

1. **Git** — git-scm.com → install with defaults. Check: `git --version`.
2. **Node.js 20 LTS** — nodejs.org → LTS installer. Check: `node -v` (v20.x) and `npm -v`.
3. **Python 3.11** — python.org → tick **"Add python.exe to PATH"**. Check: `python --version`. [mac: `brew install python@3.11`]
4. **VS Code** — code.visualstudio.com. Extensions: ESLint, Prettier, Tailwind CSS IntelliSense, Python.
5. **Claude Code** — follow the official install guide at docs.claude.com (Claude Code section), then run `claude` inside the project folder and sign in.
6. **Accounts to create (all free tiers):**
   - **MongoDB Atlas** — create an M0 cluster → Database Access: add a user → Network Access: allow `0.0.0.0/0` (needed for Render) → Connect → copy the connection string into `MONGODB_URI`.
   - **Cloudinary** — dashboard → copy cloud name, API key, API secret.
   - **Google AI Studio** (aistudio.google.com) — create a Gemini API key (optional but recommended).
   - **Kaggle** — download the "Tuberculosis (TB) Chest X-ray Database" (or Account → Create API token → place `kaggle.json` in `C:\Users\<you>\.kaggle\` and use `kaggle datasets download`).
   - **GitHub** — new repository `seenascan`.
   - **Vercel**, **Render**, **Hugging Face** — sign up with GitHub.
7. **Python environment for the AI service:**
   ```
   cd seenascan/ai-service
   python -m venv .venv
   .venv\Scripts\activate          [mac/linux: source .venv/bin/activate]
   pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
   pip install -r requirements.txt
   ```
   First model load downloads the torchxrayvision weights automatically (needs internet).
8. **Train the TB head:** put the dataset in `ai-service/data/tb/` (folders `Tuberculosis/` and `Normal/`), then
   `python train/train_tb_head.py --data data/tb --per-class 700`. Check `weights/metrics.json`.
9. **Run everything locally (3 terminals):**
   - AI: `cd ai-service && uvicorn app.main:app --reload --port 8000`
   - API: `cd server && npm install && npm run seed && npm run dev`
   - Web: `cd client && npm install && npm run dev` → open http://localhost:5173

---

## 11. Deployment

**Order: AI service → API → frontend.**

1. **AI service → Hugging Face Spaces**
   - New Space → SDK **Docker** → hardware **CPU basic (free)**.
   - Push the `ai-service/` folder contents (with `Dockerfile`, `app/`, `weights/`) to the Space repo.
   - Space Settings → Secrets: `SERVICE_KEY`.
   - URL will be `https://<user>-<space>.hf.space`. Test `/health`.
   - Free Spaces sleep when idle — open `/health` 5 minutes before the demo.
2. **API → Render**
   - New → Web Service → connect GitHub repo → Root directory `server` → Build `npm install` → Start `node src/index.js` → Instance type Free.
   - Add all `server/.env` variables; set `AI_SERVICE_URL` to the HF Space URL and `CLIENT_URL` to the Vercel URL (update after step 3).
   - Free instances sleep after inactivity — hit `/api/health` before the demo.
   - Run the seed once via Render Shell: `npm run seed`.
3. **Frontend → Vercel**
   - New Project → import repo → Root directory `client` → Framework Vite → env `VITE_API_URL=https://<render-app>.onrender.com/api`.
   - Add `client/vercel.json` with a rewrite of all routes to `/index.html` (SPA routing).
4. Update `CLIENT_URL` on Render to the final Vercel domain → redeploy. Test the full flow on the live URL on a phone.

---

## 12. Acceptance checklist (definition of done)

- [ ] Guest can upload a sample X-ray and get a full real result in < 10 s on the deployed site.
- [ ] Non-X-ray image (e.g. a selfie) is rejected by the quality check with a clear message.
- [ ] TB-positive samples score clearly higher than normal samples; heatmap overlays correctly with working opacity slider.
- [ ] Signed-in user's scan is saved, appears in Scans list and profile timeline; compare view works with two scans.
- [ ] Report switches between English and Urdu (RTL) instantly; PDF print works in both.
- [ ] Nearby doctors works with geolocation and with city search; map and list are synced; Directions/Call open correctly.
- [ ] Sharing with a platform doctor → doctor sees it in inbox → responds → patient gets notification and sees the opinion on the result page.
- [ ] Doctor signup → pending → admin approves → doctor appears in nearby results.
- [ ] Public share link works and can be revoked.
- [ ] Delete scan/account removes DB records and Cloudinary images.
- [ ] Works at 360px mobile width; keyboard navigable; no console errors.
- [ ] No purple, gradients, emoji, sparkle icons, or any AI attribution anywhere.
- [ ] Disclaimer visible on result page, PDF and share page.

---

## 13. Demo script (2 minutes)

1. Landing: "Pakistan has about 670,000 TB cases a year, and 140 people die every day."
2. Check an X-ray → add a 35-year-old with cough for 3 weeks and night sweats → upload a TB sample → watch the stages tick → **High** result, heatmap on the upper lung, Urdu toggle.
3. Doctors near you → map → "Send my report" to a SeenaScan doctor.
4. Switch to the doctor account → inbox → agree, recommend sputum test → send.
5. Back to patient → notification → doctor opinion on the report → download PDF.
6. Upload a normal sample → **Low** result. "The AI suggests, the doctor decides, and the record stays with the patient."

---

## 14. Build order for Claude Code (paste each phase as a prompt)

> Before starting: create the folder `seenascan`, put this file at `docs/SPEC.md`, and create `CLAUDE.md` containing: "Read docs/SPEC.md before any task. Follow its design rules strictly. Never add AI-tool attribution anywhere."

**Phase 1 — Scaffold (15 min)**
"Read docs/SPEC.md. Scaffold the monorepo exactly as in Section 2: client (Vite React + Tailwind with the tokens and fonts from Section 3), server (Express + Mongoose with the folder structure, error handling, security middleware), ai-service (FastAPI skeleton with /health). Add .env.example files and a root README. Make all three start locally."

**Phase 2 — AI service (30 min, can run in parallel in a second terminal)**
"Implement the AI service per Section 7: model loading, preprocessing, 18 findings, TB head as a torch Linear layer from the joblib file with heuristic fallback, Grad-CAM transparent heatmap, quality checks, /analyze with X-Service-Key, /metrics. Then write train/train_tb_head.py per 7.5 and the Dockerfile per 7.6. Add a small test script that runs /analyze on a sample image and prints the result."

**Phase 3 — Backend core (30 min)**
"Implement Section 6 models and Section 8 routes: auth (patient + doctor), profiles, scans with the async analysis job, status polling, Cloudinary upload, triage rules (7.4) in server/config/triage.js, report generation with Gemini + template fallback (EN + UR), guest tokens, share links, seed script."

**Phase 4 — Core frontend flow (40 min)**
"Build Sections 5.1–5.5 and 5.12: landing, auth, the 3-step scan wizard, analyzing screen with real stage polling, the result page with the full viewer (zoom, pan, heatmap opacity, brightness/contrast, invert, shortcuts) and report panel, EN/UR i18n with RTL, and the print/PDF route. Follow the design rules in Section 3 strictly."

**Phase 5 — Doctors, collaboration, records (30 min)**
"Build 5.6–5.11: nearby doctors with Overpass + Nominatim + platform doctors (map/list sync, filters), share-with-doctor flow, notifications, patient dashboard (scans list, filters, profile timeline with chart and compare), doctor workspace, admin panel, public share page."

**Phase 6 — Polish and deploy (20 min)**
"Go through the acceptance checklist in Section 12 and fix every failing item. Add empty states, skeletons, error boundaries, 404. Then prepare deployment per Section 11: vercel.json, Render start command, HF Space Dockerfile check. Give me exact step-by-step deploy commands."

**If time is short, cut in this order (last to cut first):** admin stats charts → compare slider → profile timeline chart → doctor stats → family profiles (use single profile). **Never cut:** upload → real analysis → result with heatmap → nearby doctors → saved history → doctor share/respond → deployment.

---

## 15. Limitations to state honestly (About the model page + pitch)

- Screening suggestion only; not a diagnosis; every result should be confirmed by a doctor and, for TB, a sputum test.
- Models are trained mostly on non-Pakistani datasets; performance on local X-rays and phone photos of films may be lower.
- Requires a frontal (PA/AP) chest X-ray; lateral views and children's X-rays are less reliable.
- Doctor feedback is stored to support future retraining on local data with consent.
