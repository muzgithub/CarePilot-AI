# CarePilot AI — MERN Rebuild Prompt (Master Spec)

**Copy this entire document into a new Cursor chat** in a fresh MERN workspace.  
Treat it as the **source of truth**. Do **not** invent a thinner product. Rebuild **CarePilot AI as it exists today**, feature-for-feature, flow-for-flow, with equivalent UX.

---

## 0. Mission

Rebuild **CarePilot AI** (currently React + Core PHP + MySQL) as a **full MERN stack** application:

| Layer | Technology |
|-------|------------|
| Frontend | React (Vite) + React Router + Tailwind CSS 4 (same visual language) |
| Backend | Node.js + Express |
| Database | MongoDB (Mongoose) |
| Auth | JWT (httpOnly cookie or Bearer token — pick one and stay consistent) |
| AI | Google Gemini API + **rule-based fallbacks** (same safety behavior) |

**Goal:** Same product, same roles, same flows, same demos, same safety rules — only the stack changes.

**Do not:**
- Skip medical role, Care Agent, AI scoreboard, voice STT, stock requests, or payments
- Turn it into a generic hospital CRUD demo
- Diagnose diseases with AI
- Drop disclaimers
- Replace guided role-based demos with a single vague tour

**Do:**
- Port every user-visible flow end-to-end
- Keep UI patterns close to the original (role nav, More menu, teal/slate theme, demo coach)
- Prefer parity first; optimize later

---

## 1. Product one-liner

> CarePilot is an **AI care navigator** — not a diagnosis app.  
> It routes patients to the right department, runs a multi-step Care Agent (human confirms doctor), supports doctor visits + Rx, medical dispense + stock requests, payments, and messages.

**Mandatory disclaimer (everywhere AI / intake / briefing / scoreboard):**  
> This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.

---

## 2. Demo accounts (seed identically)

Password for all: **`Password@123`**

| Email | Role |
|-------|------|
| `admin@carepilot.local` | admin |
| `patient@carepilot.local` | patient |
| `doctor@carepilot.local` | doctor |
| `medical@carepilot.local` | medical |
| Optional specialist doctors with logins (Pulmonology, Cardiology, ENT, Orthopedics) | doctor |

Also support role `navigator` (= admin powers) in schema even if not seeded.

---

## 3. Roles & permissions (must match)

### Patient
- Home with big action cards
- Symptom forms (create, list, detail) + **Speak symptoms (Web Speech STT)**
- Book / cancel visits
- View prescriptions; AI explain + TTS readout
- Pharmacy: **Rx-only** order (no full inventory browse)
- Payments: pay pending (simulated UPI/card/cash)
- Messages, reminders, journey timeline, reports upload
- **Cannot:** assign doctors, mark attendance, create stock catalog, admin boards

### Doctor
- Landing: Doctor desk (`/app/doctor-dashboard`)
- Sees **only assigned** patients (+ appointment-linked)
- AI briefing on patient workspace — **Refresh with Gemini** (source: `gemini` \| `rules`)
- Complete visit: notes, optional AI rewrite, suggested revisit date → patient urgent reminders
- Mark no-show / cancel as allowed
- Create prescription from pharmacy stock + quantities → **Issue**
- AI scoreboard access
- **Cannot:** invent unassigned patient access; create catalog medicines as medical does via request

### Medical
- Landing: Medicines desk (`/app/pharmacy`)
- Tabs: **List** (give-status patient-wise & prescription-wise: `not_given` \| `partial` \| `given`) · **Give** (dispense from issued Rx) · **Stock** (+10 adjust; request restock/new)
- Patients list (read)
- Messages for stock approve/reject
- **Cannot:** create new catalog medicines alone (admin approves requests)
- **Must not** break HTTP response when notifying admin (use system notify that doesn’t ACL-kill the request)

### Admin / Navigator
- Home, patients, doctors (create with **email + password** required for assign)
- Symptom forms → **Run Care Navigation Agent** → human confirm doctor → slot hints
- Manual assign still available
- **AI scoreboard** `/app/ai-lab` (28 gold cases; Rules vs Gemini vs Gold %)
- Pharmacy: inventory CRUD, fulfill orders, **approve/reject stock requests**
- Payments board: filter pending/completed/failed; by patient; by prescription id; summary amounts
- Analytics, system status, journey, notifications, etc.

---

## 4. Master end-to-end journey (must all work)

```text
1. Patient: symptoms (voice or type) + lifestyle fields
2. Admin: Run Care Agent → department → doctor draft → CONFIRM assign → slot hints
3. (Optional) Admin/Doctor: AI scoreboard evaluation
4. Patient: book visit
5. Doctor: Gemini/rules briefing → complete visit (rewrite + revisit) → Issue Rx
6. Medical: Give medicines (fulfilled order) OR patient Rx-only order
7. Medical: stock request if needed → Admin approve (buy & add) / reject → notify medical
8. System: ensure pending payment + notify patient (urgent) + notify admins
9. Patient: pay simulated checkout → admin sees paid; notify on paid optional
10. Messages / journey timeline reflect events
```

---

## 5. AI features (parity required)

### 5.1 Care Navigation Agent
- `POST /api/ai/care-agent/interviews/:id/run`
- Body optional: `{ confirm_doctor_id, slot_date }`
- Steps with status + progress %:
  1. intake  
  2. lifestyle  
  3. department recommendation  
  4. doctor suggestions  
  5. assign (`needs_confirm` until confirm)  
  6. soft slot hints  
- **Never auto-assign** without confirm
- UI: teal agent card on interview detail with progress bar + confirm dropdown (admin)

### 5.2 Specialist / department recommendation
- Allowlisted departments (General Medicine, Emergency Medicine, Cardiology, Pulmonology, Gastroenterology, Neurology, Dermatology, Orthopedics, ENT, Ophthalmology, Psychiatry, Gynecology, Urology, Endocrinology, Pediatrics)
- Priority: `routine` \| `soon` \| `urgent`
- Gemini JSON → normalize to allowlist; else keyword **rules**
- Persist `source`, reason, disclaimer
- Never diagnose

### 5.3 Routing scoreboard
- Page `/app/ai-lab`
- ~28 labeled gold cases (same idea as PHP `RoutingEvalService`)
- Compare Rules vs Gemini vs Gold; show accuracy %
- Works with Gemini off (rules-only)

### 5.4 Voice STT
- Symptom form: Speak symptoms via `webkitSpeechRecognition` / `SpeechRecognition`
- Chrome/Edge; graceful message if unsupported

### 5.5 Doctor briefing
- Generate on demand (prefer Gemini when requested); fallback rules
- Show `source` badge

### 5.6 Visit discussion rewrite
- Raw notes → clinical summary via Gemini/rules; store source

### 5.7 Prescription explain + TTS
- Plain-language overview per med; browser speechSynthesis readout

### 5.8 Report summarize
- Upload + summarize (Gemini/rules)

### 5.9 Lifestyle analysis
- Rule-based scores feeding agent/recommendation

**Gemini:** env `GEMINI_API_KEY`, `GEMINI_MODEL`. On failure/429 → rules; log debug; never crash the product.

---

## 6. Domain modules to implement (complete list)

Auth (login/register/forgot-reset) · Users/roles · Patients · Doctors (+ login link) · Health interviews · Lifestyle · Specialist recommendations · Assignments · Appointments (slots, book, cancel, complete, no_show, revisit) · Doctor dashboard · Prescriptions (draft/issue/cancel/explain/voice) · Pharmacy medicines · Pharmacy orders · Medical dispense board · Stock requests · Payments (payable, simulate, list filters, pending ensure on visit complete & order) · Notifications (in_app/toast/email/sms mock previews; system `deliverToUser` / notifyAdmins) · Follow-ups/reminders · Journey timeline · Reports · Analytics/dashboard · Integration/system status · **Guided demos**

---

## 7. Guided demos (must port)

- Button: **▶ Watch demo**
- Tours: `full`, `patient`, `doctor`, `admin`, `medical`
- **Role filter:**
  - admin / navigator / guest → all 5
  - patient → patient only (auto-start)
  - doctor → doctor only (auto-start)
  - medical → medical only (auto-start)
- Admin full story may switch demo accounts; other roles **stay on their login**
- Plain-language steps: Look here / What to do / Step N of M
- Cover latest flows: voice, Care Agent, scoreboard, briefing, medical desk, stock, payments

---

## 8. UX / design requirements

- Preserve CarePilot look: CSS variables, teal accent, slate surfaces, light/dark if present
- Role-based primary nav + More menu (match original `roleHome` structure)
- Medical desk themed; no broken light-mode contrast
- Interview detail: Care Agent panel
- Payments: patient pay UI; admin filter board + summary cards
- Landing copy: AI care navigation, not diagnosis
- Safety amber callouts on AI pages
- Responsive; avoid generic purple SaaS look

---

## 9. MERN project structure (target)

```text
CarePilot-MERN/
  README.md
  docs/
    CAREPILOT_MASTER_GUIDE.md      # copy from original
    CAREPILOT_PRESENTATION.md      # copy from original
    MERN_REBUILD_PROMPT.md         # this file
  client/                          # React Vite frontend
    src/
      api/
      components/
      context/
      demo/tours.js
      pages/
      lib/speech.js
      utils/roleHome.js
  server/                          # Express API
    src/
      config/
      models/                      # Mongoose
      routes/
      controllers/ or services/
      middleware/auth.js
      utils/gemini.js
      seeds/
    package.json
  package.json                     # optional workspace root
```

API base example: `http://localhost:5000/api`  
Frontend: `http://localhost:5173` with Vite proxy to API.

---

## 10. Data modeling notes (MongoDB)

Map MySQL tables → collections with clear refs (`ObjectId`):

users, patients, doctors, health_interviews, lifestyle_analyses, specialist_recommendations, patient_doctor_assignments, appointments, prescriptions (+ items), pharmacy_medicines, pharmacy_orders (+ items), stock_requests, payments, notifications, follow_ups, medical_reports, etc.

Indexes on: user email, role, patient.user_id, doctor.user_id, assignment status, appointment scheduled_at, prescription status, payment status.

Seed script must create demo users + sample inventory + at least one interview path for demos.

---

## 11. Critical business rules (do not break)

1. No disease diagnosis  
2. Doctor privacy (assigned only)  
3. Doctor must have login to assign  
4. Rx must be **issued** before order/dispense  
5. Patient pharmacy = prescribed items only  
6. Medical cannot create catalog SKU alone  
7. Agent never silent-assigns  
8. Payments simulated  
9. Cross-role notifications must not return Forbidden after successful business action  
10. Completing visit / fulfilling-dispense order should **ensurePending** payment + notify  

---

## 12. Implementation order (recommended)

1. Monorepo scaffold + env + health check  
2. Auth + users + role guards  
3. Patients + Doctors  
4. Health interviews + lifestyle + specialist recommend  
5. Care Agent + AI Lab scoreboard  
6. Assignments + Appointments + visit complete/rewrite/revisit  
7. Doctor dashboard + briefing  
8. Prescriptions + explain + TTS  
9. Pharmacy + medical desk + stock requests  
10. Payments + notifications wiring  
11. Follow-ups, journey, reports, analytics  
12. Guided demos + seed polish  
13. Parity QA against original flows  

---

## 13. Acceptance criteria (definition of done)

A judge can:

1. Login as each of 4 roles  
2. Run patient voice → admin Care Agent → confirm doctor  
3. Open AI scoreboard and see Rules %  
4. Doctor briefing + complete visit + issue Rx  
5. Medical Give + stock request → admin approve  
6. Patient see payment pending + pay  
7. Watch demo respects role filtering  
8. Disclaimer visible on AI surfaces  
9. App works with Gemini **off** (rules fallback)

---

## 14. Reference docs in this repo

If present under `docs/`, follow them for narrative and slide content:

- `CAREPILOT_MASTER_GUIDE.md`  
- `CAREPILOT_PRESENTATION.md`  

If the original PHP app is available nearby for visual/API reference, match behavior — but **implement in MERN**, do not call the PHP API from production code.

---

## 15. First message to the coding agent

After uploading this file into the new project, start with:

> Read `docs/MERN_REBUILD_PROMPT.md` fully. Scaffold the CarePilot-MERN monorepo (`client` + `server`) per section 9, add env examples, health routes, and a seed plan. Then implement Auth + role guards. Confirm before building modules beyond Auth. Do not skip later modules — this prompt is the full scope.

---

**End of MERN rebuild prompt.**

---

## Appendix — Post-parity hardening (implemented in CarePilot-MERN)

The live MERN app also includes these handoff fixes beyond the original §13 checklist. Keep them when extending:

1. **List ACL** — `server/src/utils/scopeFilters.js`; `patient_id` / `doctor_id` queries cannot escalate  
2. **Assign notify** — patient + doctor on confirm (`assignmentService`)  
3. **Book prefill** — `?doctor_id&date&scheduled_at` + `GET /api/assignments/mine`  
4. **Medical gates** — view interviews only; no create; no payments  
5. **404** for unknown `/app/*` routes  
6. Guided demos updated in `client/src/demo/tours.js` (full story includes book step)

Docs: Master Guide, KT, Complete Workflow, Presentation, root README.
