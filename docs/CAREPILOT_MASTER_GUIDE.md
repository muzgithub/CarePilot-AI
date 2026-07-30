# CarePilot AI — Master Guide (MERN)

**Product:** CarePilot AI — Healthcare Navigation Platform  
**Stack:** MongoDB · Express · React (Vite) · Node.js  
**Version:** MERN parity build + post-parity ACL / handoff hardening  
**Safety rule (always):** *This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.*

This is the **single master document** for the CarePilot MERN project: vision, architecture, roles, modules, AI, demos, and how to run/present the product.

**Companion docs**

| Document | Purpose |
|----------|---------|
| [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md) | Knowledge transfer — folder map, APIs, every flow step-by-step |
| [`CAREPILOT_COMPLETE_WORKFLOW.md`](./CAREPILOT_COMPLETE_WORKFLOW.md) | Click-path workflows for trainers / QA |
| [`CAREPILOT_PRESENTATION.md`](./CAREPILOT_PRESENTATION.md) | Slide script for demos / judges / stakeholders |
| [`MERN_REBUILD_PROMPT.md`](./MERN_REBUILD_PROMPT.md) | Original rebuild specification (parity checklist) |
| [`../README.md`](../README.md) | Quick start |

---

## Table of contents

1. [What CarePilot is](#1-what-carepilot-is)
2. [One-line pitch](#2-one-line-pitch)
3. [Tech stack & how to run](#3-tech-stack--how-to-run)
4. [Demo accounts](#4-demo-accounts)
5. [Roles at a glance](#5-roles-at-a-glance)
6. [Master end-to-end journey](#6-master-end-to-end-journey)
7. [Role playbooks](#7-role-playbooks)
8. [AI features](#8-ai-features)
9. [Module catalog](#9-module-catalog)
10. [Business rules & safety](#10-business-rules--safety)
11. [Watch demo (guided tours)](#11-watch-demo-guided-tours)
12. [Live demo script](#12-live-demo-script)
13. [API map](#13-api-map)
14. [Project layout](#14-project-layout)
15. [Troubleshooting](#15-troubleshooting)

---

## 1. What CarePilot is

CarePilot is an **AI-assisted care navigation platform** for clinics and hospitals.

It helps a person who feels unwell:

1. Describe symptoms (type or **voice**)
2. Get a **department suggestion** (not a disease name)
3. Get matched to a **doctor with a login** (human confirms)
4. Attend a visit (notes, AI rewrite, revisit date)
5. Receive an **issued prescription**
6. Get medicines from **medical staff** (or order Rx-only)
7. Pay **pending bills** (simulated)
8. Receive **messages / reminders** and see a **journey timeline**

**CarePilot navigates care. It does not diagnose disease.**

---

## 2. One-line pitch

> **CarePilot uses AI to safely route patients to the right care — with a Care Navigation Agent, measurable routing accuracy, and a full clinic loop from symptoms to medicine to payment.**

---

## 3. Tech stack & how to run

| Layer | Technology |
|-------|------------|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, Recharts |
| Backend | Node.js + Express |
| Database | MongoDB (Mongoose) |
| Auth | JWT **Bearer** token in `localStorage` |
| AI | Google Gemini API + **rule-based fallbacks** |
| Theme | Light / Dark via `data-theme` + CSS variables |

### URLs (local)

| Piece | URL / command |
|-------|----------------|
| UI | http://localhost:5180 |
| API | http://localhost:5000 |
| Health | `GET http://localhost:5000/api/health` |
| System status | http://localhost:5180/app/integration |
| MongoDB | `mongodb://127.0.0.1:27017/carepilot` |

### Setup

```powershell
# API
cd E:\Self\CarePilot-MERN\server
copy .env.example .env
npm install
npm run seed
npm run dev

# UI (second terminal)
cd E:\Self\CarePilot-MERN\client
npm install
npm run dev
```

Vite proxies `/api` → `http://localhost:5000`.

### Environment (`server/.env`)

| Variable | Meaning |
|----------|---------|
| `PORT` | API port (default `5000`) |
| `MONGODB_URI` | Mongo connection string |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | Auth token |
| `CLIENT_ORIGIN` | CORS origin (`http://localhost:5180`) |
| `GEMINI_API_KEY` | Optional — empty = rules fallback |
| `GEMINI_MODEL` | e.g. `gemini-2.0-flash` |

### Parity QA

```powershell
cd E:\Self\CarePilot-MERN
node scripts/parity-qa.mjs
```

Runs the §13 acceptance checklist against a live API (login, Care Agent, AI Lab, Rx, pharmacy, pay, demos, disclaimers).

---

## 4. Demo accounts

Password for **all**: `Password@123`

| Email | Role |
|-------|------|
| `admin@carepilot.local` | admin |
| `patient@carepilot.local` | patient |
| `doctor@carepilot.local` | doctor (General Medicine) |
| `medical@carepilot.local` | medical |
| `pulm@carepilot.local` | doctor — Pulmonology |
| `cardio@carepilot.local` | doctor — Cardiology |
| `ent@carepilot.local` | doctor — ENT |
| `ortho@carepilot.local` | doctor — Orthopedics |

Role `navigator` exists in schema (admin-equivalent powers) even if not seeded.

Login page has one-click **Try a demo account** chips.

---

## 5. Roles at a glance

| Role | Lands on | Can do | Cannot do |
|------|----------|--------|-----------|
| **Patient** | `/app/home` | Symptoms (voice), **View detail**, book visits (assigned doctor prefill), view Rx + explain/TTS, Rx-only pharmacy order, pay, reports, journey, messages | Assign doctors, stock catalog, admin boards |
| **Doctor** | `/app/doctor-dashboard` | Assigned patients only (ACL), AI briefing, complete visit, issue Rx, AI Lab, assignment notifications | Invent unassigned patient access; approve stock requests |
| **Medical** | `/app/pharmacy` | Dispense (Give), stock adjust, stock **request**, patients read, **View** symptom forms | Create interviews; catalog medicines alone; Care Agent confirm; **payments** |
| **Admin / Navigator** | `/app/home` | Doctors (email+password), Care Agent confirm (+ notify), AI Lab, approve stock, payments board, analytics, system status | — |

Header shows: **Name (role)**. Theme toggle: **Light / Dark**.

---

## 6. Master end-to-end journey

```text
1. Patient: symptoms (voice or type) + lifestyle fields → View detail on list
2. Admin: Run Care Agent → department → doctor draft → CONFIRM assign
   → notifies patient + doctor → slot hints link to Book (prefilled)
3. (Optional) Admin/Doctor: AI scoreboard (Rules % vs Gemini % vs Gold)
4. Patient: book visit (slots) — assigned doctor / query params prefill
5. Doctor: briefing → complete visit (rewrite + revisit) → Issue Rx
6. Medical: Give medicines OR patient places Rx-only order
7. Medical: stock request if low → Admin approve / reject → notify medical
8. System: pending payment + notify patient (urgent) + notify admins
9. Patient: pay simulated UPI/card/cash → history updates
10. Messages / journey timeline reflect events
```

### Quick click path (judges)

1. Login **patient** → **Tell your symptoms** → Speak or type → Save  
2. Logout → **admin** → Symptom forms → **View detail** → **Run Care Agent** → Confirm doctor  
3. Optional: **AI scoreboard** → Run evaluation  
4. **patient** → Visits → Book (prefilled) or click a Care Agent slot hint  
5. **doctor** → Messages (assignment) → My desk → briefing → Complete visit → Issue Rx  
6. **medical** → Give medicines → Select Rx → Give  
7. **medical** → Stock → Request restock → **admin** → Pharmacy → Approve  
8. **patient** → Payments → Pay pending  

---

## 7. Role playbooks

### Patient

- **Home** — big action cards  
- **Symptoms** — list with **View detail** / new / detail; **Speak symptoms** (Web Speech STT)  
- **Visits** — book (assigned doctor + Care Agent query prefill) / cancel  
- **Medicines** — issued Rx; Explain + voice readout  
- **Order medicines** — only prescribed lines (`/api/pharmacy/orderable`)  
- **Payments** — pending + simulate pay  
- **More** — doctors, reports, reminders, journey, messages, overview  

### Doctor

- **My desk** — today’s schedule, assigned patients only (ACL), patient workspace  
- **Messages** — new assignment alerts after admin confirm  
- **Briefing** — Gemini or rules; Refresh  
- **Complete visit** — discussion, optional AI rewrite, suggested revisit → follow-ups  
- **Prescriptions** — draft → Issue (links pharmacy stock when name matches)  
- **AI scoreboard** — routing accuracy  

### Medical

- **Stock requests** — ask admin to buy/add  
- **Prescription status** — not_given / partial / given  
- **Give medicines** — dispense from issued Rx (creates fulfilled order + pending payment)  
- **Orders / Inventory / Stock** — fulfill, adjust (+/−), request restock  
- **Symptom forms** — **View detail** only (cannot create)  
- **Payments** — not available  

### Admin

- Create **doctors with login email + password** (required for Care Agent assign)  
- **Care Agent** on interview detail — confirm notifies patient + doctor; slot hints → Book links  
- **Pharmacy** — catalog CRUD, approve stock requests  
- **Payments** board, **Analytics**, **System status**, **Dashboard** charts  

---

## 8. AI features

| Feature | Where | Behavior |
|---------|--------|----------|
| Speak symptoms | Interview form | Browser Web Speech API (STT) |
| Lifestyle analysis | Interview detail | Gemini JSON or rules scores |
| Specialist / department | Interview detail | Department + reason — **not disease** |
| Care Navigation Agent | Interview detail (admin) | Multi-step: analyze → suggest → **human confirm** → slots |
| AI Lab / scoreboard | `/app/ai-lab` | Golden cases; Rules % vs Gemini % |
| Doctor briefing | Doctor desk workspace | Gemini or rules summary |
| Visit rewrite | Complete visit | Short clinical rewrite |
| Report summarize | Reports | Extract + summarize |
| Rx explain + TTS | Prescriptions | Purpose / dosage / precautions + speech |

If `GEMINI_API_KEY` is missing or fails → **rules fallback**. Source field shows `gemini` | `rules`.

---

## 9. Module catalog

| Module | UI route(s) | API prefix |
|--------|-------------|------------|
| Auth | `/login`, `/register`, forgot/reset | `/api/auth` |
| Home | `/app/home` | — |
| Dashboard / charts | `/app/dashboard` | `/api/dashboard` |
| Patients | `/app/patients` | `/api/patients` |
| Doctors | `/app/doctors` | `/api/doctors` |
| Health interviews | `/app/health-interviews` | `/api/health-interviews` |
| Care Agent / AI Lab | interview detail, `/app/ai-lab` | `/api/ai`, `/api/assignments` |
| Appointments | `/app/appointments` | `/api/appointments` |
| Doctor desk | `/app/doctor-dashboard` | `/api/doctor-dashboard` |
| Prescriptions | `/app/prescriptions` | `/api/prescriptions` |
| Pharmacy | `/app/pharmacy` | `/api/pharmacy` |
| Payments | `/app/payments` | `/api/payments` |
| Notifications | `/app/notifications` | `/api/notifications` |
| Follow-ups | `/app/follow-ups` | `/api/follow-ups` |
| Journey | `/app/journey` | `/api/journey` |
| Reports | `/app/reports` | `/api/reports` |
| Analytics | `/app/analytics` | `/api/analytics` |
| System status | `/app/integration` | `/api/integration` |
| Guided demos | ▶ Watch demo | Client tours (`client/src/demo/tours.js`) |

---

## 10. Business rules & safety

1. **Never diagnose** — department / lifestyle / briefing / explain only.  
2. **Disclaimer** on AI surfaces (interviews, Care Agent, AI Lab, briefing, Rx explain, analytics, journey, integration).  
3. **Human confirms** doctor assignment — agent never auto-assigns.  
4. **Assign notifies** patient + doctor (`deliverToUser`).  
5. Doctors need **user login** to be assignable.  
6. Patient pharmacy = **Rx-only** orderable lines.  
7. Medical cannot create catalog alone — **stock request → admin approve**.  
8. Medical **cannot create** health interviews or use **payments**.  
9. Visit complete / pharmacy fulfill → **pending payment** + notifications.  
10. List APIs use **scopeFilters** — `patient_id` / `doctor_id` query cannot escalate role scope.  
11. Book page prefills from `?doctor_id&date&scheduled_at` and `GET /api/assignments/mine`.  
12. Client must send Mongo ObjectIds as **strings** (never `Number(id)`).  
13. API envelope: `{ success, message, data }`.  
14. Unknown `/app/*` → **404** page.

---

## 11. Watch demo (guided tours)

Press **▶ Watch demo** on Landing, Login, Home, or header.

| Viewer role | Tours available |
|-------------|-----------------|
| admin / navigator / guest | full, patient, doctor, admin, medical |
| patient / doctor / medical | **own tour only** (auto-starts) |

Admin **full** story may switch demo accounts; other roles stay on their login.  
Full tour includes a **book (prefill)** step after Care Agent. Medical tour includes **view-only** symptom forms.

---

## 12. Live demo script

**Timebox ~8–10 minutes**

1. **Pitch (30s)** — Navigator, not diagnosis; disclaimer.  
2. **Patient voice (90s)** — Speak symptoms → save → show **View detail**.  
3. **Admin Care Agent (2m)** — Run agent → confirm doctor → show notify + slot Book links.  
4. **AI Lab (60s)** — Run eval → show Rules %.  
5. **Patient book (30s)** — Open Book; show prefilled doctor/slot.  
6. **Doctor (90s)** — Assignment message → briefing → complete visit → Issue Rx.  
7. **Medical (90s)** — Give medicines; optional stock request; optional View form.  
8. **Payment (60s)** — Patient pays pending.  
9. **Close** — System status 25/25; Gemini optional.

---

## 13. API map

Auth uses `Authorization: Bearer <token>`.

| Area | Key endpoints |
|------|----------------|
| Health | `GET /api/health` |
| Auth | `POST /api/auth/login`, `register`, `GET /me`, forgot/reset |
| Patients / Doctors | CRUD under `/api/patients`, `/api/doctors` |
| Interviews | CRUD + `.../lifestyle-analysis`, `.../specialist-recommendation` |
| Care Agent | `POST /api/ai/care-agent/interviews/:id/run` |
| Assignments | `GET /api/assignments/suggestions/:interviewId`, `POST /api/assignments`, `GET /api/assignments/mine` (patient) |
| AI Lab | `GET/POST /api/ai/routing-eval`, `GET .../cases` |
| Appointments | slots, book, cancel, complete, no-show, rewrite, notes |
| Doctor desk | `GET /api/doctor-dashboard`, patient-workspace, briefing |
| Prescriptions | CRUD, issue, cancel, explain |
| Pharmacy | medicines, stock, orders, dispense, stock-requests |
| Payments | list, payable, simulate (**not** medical) |
| Notifications / Follow-ups / Journey / Reports / Analytics / Dashboard / Integration | matching `/api/*` prefixes |

ACL helper: `server/src/utils/scopeFilters.js` (`applyPatientIdScope`, `applyDoctorIdScope`).

Full step-level detail: [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md).

---

## 14. Project layout

```text
CarePilot-MERN/
  client/                 # Vite React UI (:5180)
    src/
      api/client.js       # Axios REST client
      components/         # Layout, demos, modals
      context/            # Auth, Theme, Toast, DemoTour
      demo/tours.js       # Guided demo scripts
      pages/              # Route screens
      utils/roleHome.js   # Role nav + home cards
  server/                 # Express API (:5000)
    src/
      config/             # env, db, constants
      models/             # Mongoose schemas
      routes/             # HTTP routers
      services/           # Business logic
      middleware/         # auth, errors
      seeds/seed.js       # Demo data
    .env.example
  docs/                   # This guide + KT + presentation
  scripts/parity-qa.mjs   # Acceptance harness
  README.md
```

---

## 15. Troubleshooting

| Symptom | Fix |
|---------|-----|
| UI loads but API fails | Start `server` on `:5000`; check MongoDB |
| Login works, pages empty | Re-seed: `cd server && npm run seed` |
| Care Agent cannot assign | Doctor must have login email; create under Doctors |
| Book not prefilled | Confirm assignment first, or open a Care Agent slot-hint link |
| Medical 403 on payments / create interview | Expected — role is pharmacy desk only |
| Gemini errors | Clear or set `GEMINI_API_KEY`; rules still work |
| Light mode hard to read | Theme toggle; CSS remaps in `client/src/index.css` |
| ObjectId validation / NaN | Send IDs as strings from client |
| Port 5180 busy | Stop other Vite; config uses `strictPort: true` |
| Integration not green | Login as admin → `/app/integration` |
| Unknown `/app/...` | Shows **Page not found** (404) |

---

**End of master guide.** For handoff deep-dives, open [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md).
