# CarePilot AI — MERN

Full-stack **AI care navigation** platform (React + Express + MongoDB).  
CarePilot routes patients to the right care — **it does not diagnose disease**.

## Documentation

| Doc | Purpose |
|-----|---------|
| [`docs/README.md`](docs/README.md) | Documentation index |
| [`docs/CAREPILOT_MASTER_GUIDE.md`](docs/CAREPILOT_MASTER_GUIDE.md) | Complete project / product guide |
| [`docs/CAREPILOT_KT_GUIDE.md`](docs/CAREPILOT_KT_GUIDE.md) | **KT** — architecture, APIs, **all flows**, handoff checklist |
| [`docs/CAREPILOT_COMPLETE_WORKFLOW.md`](docs/CAREPILOT_COMPLETE_WORKFLOW.md) | Click-path workflows (trainers / QA) |
| [`docs/CAREPILOT_PRESENTATION.md`](docs/CAREPILOT_PRESENTATION.md) | Presentation / pitch slide script |
| [`docs/MERN_REBUILD_PROMPT.md`](docs/MERN_REBUILD_PROMPT.md) | Original MERN parity specification |

## Stack

| Layer | Tech |
|-------|------|
| Client | React (Vite) + React Router + Tailwind CSS 4 |
| Server | Node.js + Express |
| DB | MongoDB (Mongoose) |
| Auth | JWT **Bearer** token (`localStorage`) |
| AI | Google Gemini + **rule-based fallbacks** |

## Structure

```text
CarePilot-MERN/
  client/     # Vite React frontend (:5180)
  server/     # Express API (:5000)
  docs/       # Master guide, KT, presentation
  scripts/    # parity-qa.mjs
```

## Prerequisites

- Node.js 20+
- MongoDB running locally (`mongodb://127.0.0.1:27017`)

## Setup

```powershell
cd E:\Self\CarePilot-MERN\server
copy .env.example .env
npm install
npm run seed

cd E:\Self\CarePilot-MERN\client
npm install
```

## Run (two terminals)

```powershell
# Terminal 1 — API
cd E:\Self\CarePilot-MERN\server
npm run dev

# Terminal 2 — UI
cd E:\Self\CarePilot-MERN\client
npm run dev
```

- **UI:** http://localhost:5180  
- **API health:** http://localhost:5000/api/health  
- Vite proxies `/api` → `:5000`

## Demo accounts

Password for all: **`Password@123`**

| Email | Role |
|-------|------|
| `admin@carepilot.local` | admin |
| `patient@carepilot.local` | patient |
| `doctor@carepilot.local` | doctor |
| `medical@carepilot.local` | medical |

Specialists also seeded: `pulm@`, `cardio@`, `ent@`, `ortho@` `@carepilot.local`.

## Modules

Auth · Patients · Doctors · Health interviews · Lifestyle · Specialist routing · Care Agent · AI Lab · Appointments · Doctor desk · Prescriptions · Pharmacy / medical desk · Payments · Notifications · Follow-ups · Journey · Reports · Analytics · Dashboard · System status · Guided demos (▶ Watch demo)

## Guided demos

Press **▶ Watch demo** on Home / header / Login.

| Role | Tours available |
|------|-----------------|
| admin / navigator / guest | full, patient, doctor, admin, medical |
| patient / doctor / medical | own tour only (auto-starts) |

Full story includes **book with prefill** after Care Agent confirm. Medical tour covers **view-only symptom forms**.

## System status

- UI: `/app/integration` (admin / navigator)
- API: `GET /api/integration/status`

## Security / handoff notes (post-parity)

- List APIs scope `patient_id` / `doctor_id` — query params cannot escalate access  
- Confirm assignment notifies **patient + doctor**  
- Book page prefills from `?doctor_id&date&scheduled_at` and `GET /api/assignments/mine`  
- Medical: view interviews; **no** create interview, **no** payments  
- Unknown `/app/*` routes show **404** (not “coming soon”)

## Parity QA

```powershell
cd E:\Self\CarePilot-MERN
node scripts/parity-qa.mjs
```

Expect **29/29** when API + Mongo are up.

## Master journey

```text
Patient symptoms (voice) → Admin Care Agent (confirm doctor + notify)
→ Book visit (prefilled) → Doctor briefing + complete + Issue Rx
→ Medical Give / stock request → Admin approve
→ Patient pay pending → Messages / journey
```

## Safety

> This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.
