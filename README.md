# CarePilot AI — MERN

Full-stack **AI care navigation** platform (React + Express + MongoDB).  
CarePilot routes patients to the right care — **it does not diagnose disease**.

**Developed by Muzaffar Ahmed**

## Documentation

**Updated flow:** Sick → Suggest → Book → Visit → (Suggest another doctor?) → Rx / scan → Medicine → Pay  
**Also:** EN/HI/TA · Razorpay + desk collect + guest pay · Today board (all staff) · fee badges · separate lab vs Rx upload · referral prior-lab ACL · symptom-grouped care PDF · invoice PDF

| Doc | Purpose |
|-----|---------|
| [`docs/CarePilot_Client_Demo.pptx`](docs/CarePilot_Client_Demo.pptx) | Role-wise client screenshare PPT (**Developed by Muzaffar Ahmed**) |
| [`docs/CAREPILOT_CLIENT_DEMO.md`](docs/CAREPILOT_CLIENT_DEMO.md) | Click / say script |
| [`docs/CAREPILOT_PRODUCT_GUIDE.md`](docs/CAREPILOT_PRODUCT_GUIDE.md) | Complete product guide |
| [`docs/CAREPILOT_KT_GUIDE.md`](docs/CAREPILOT_KT_GUIDE.md) | Engineering / APIs |
| [`docs/CAREPILOT_QA_GUIDE.md`](docs/CAREPILOT_QA_GUIDE.md) | QA checklist |
| [`docs/CAREPILOT_SMTP_SETUP.md`](docs/CAREPILOT_SMTP_SETUP.md) | SMTP / email |
| [`docs/README.md`](docs/README.md) | Docs index |

## Stack

| Layer | Tech |
|-------|------|
| Client | React (Vite) + React Router + Tailwind CSS 4 |
| Server | Node.js + Express |
| DB | MongoDB (Mongoose) |
| Auth | JWT **Bearer** token (`localStorage`) |
| AI | Google Gemini (**preferred**) + **rule-based fallbacks** |

## Structure

```text
CarePilot-MERN/
  client/     # Vite React frontend (:5180)
  server/     # Express API (:5000)
  docs/       # Client demo PPT + product / KT guides
  scripts/    # parity-qa.mjs · generate_client_demo.py
```

## Prerequisites

- Node.js 20+
- MongoDB running at `mongodb://127.0.0.1:27017`

## Quick start

```powershell
# Terminal 1 — API
cd server
copy .env.example .env   # first time
npm install
npm run seed
npm run dev

# Terminal 2 — UI
cd client
npm install
npm run dev
```

| URL | Purpose |
|-----|---------|
| http://localhost:5180 | UI |
| http://localhost:5000/api/health | API health |

Demo password for all seeded users: **`Password@123`**

## Key product surfaces

- **Languages:** English · Hindi · Tamil (landing, login, app chrome / nav)
- **Lab upload:** `/app/reports` only
- **Prescription scan:** `/app/prescriptions/new` (images, PDF, DOC/DOCX + extract)
- **Suggest another doctor:** Doctor desk → optional book; unlocks prior labs for referred MD
- **Care report PDF:** Journey → download, **grouped by symptom**
- **Payments:** Razorpay test/live · desk collect · guest `/pay/:token` · combined pay · audit log · receipt email
- **Today board:** Admin, doctor, and medical home dashboards

- **▶ Demo:** Full + role tours in `client/src/demo/tours.js`

Regenerate PPT: `python scripts/generate_client_demo.py`

## Test

```powershell
npm test          # unit tests (slots, pay tokens, HMAC)
npm run test:qa   # full parity QA against running API
```
