# CarePilot AI — Knowledge Transfer (KT) Guide

**Developed by Muzaffar Ahmed**

**Audience:** developers, QA, support, and new team members taking over the MERN codebase  
**Repo:** `E:\Self\CarePilot-MERN`  
**Companions:** [`CAREPILOT_PRODUCT_GUIDE.md`](./CAREPILOT_PRODUCT_GUIDE.md) · [`CAREPILOT_CLIENT_DEMO.md`](./CAREPILOT_CLIENT_DEMO.md) · [`CAREPILOT_QA_GUIDE.md`](./CAREPILOT_QA_GUIDE.md) · [`CAREPILOT_SMTP_SETUP.md`](./CAREPILOT_SMTP_SETUP.md)

**Updated clinic flow:** Sick → Suggest → Book → Visit → (optional Suggest another doctor) → Rx / scan → Medicine → Pay · EN/HI/TA · symptom-grouped care PDF

This KT covers **architecture, folder ownership, conventions, every major flow, APIs, data model, and a handoff checklist**.

---

## 1. Handoff snapshot

| Item | Value |
|------|-------|
| Product | CarePilot AI — care navigator (not diagnosis) |
| Stack | MongoDB + Express + React (Vite) + Node |
| UI | http://localhost:5180 |
| API | http://localhost:5000 |
| DB | `mongodb://127.0.0.1:27017/carepilot` |
| Auth | JWT Bearer in `localStorage` key used by `AuthContext` |
| Demo password | `Password@123` |
| Parity QA | `node scripts/parity-qa.mjs` |
| Safety | Disclaimer on all AI surfaces; human confirms doctor |

### Status (as delivered)

- Modules 1–12 implemented (auth → demos/integration)
- **Suggested doctors & book** (Gemini-first, department-only, Auto/Manual)
- **Doctor booked** status on interview list/detail; appointment may store `health_interview_id`
- **Doctor desk** surfaces patient details + full latest intake
- **Two-bill payments:** `doctor_fee` / `medicine_fee`
- **Ask AI** (`/api/assistant`) with role ACL
- Gemini-first AI paths; rules automatic fallback
- Dashboard `/app/dashboard` wired; light/dark theme
- Guided demos updated for all roles (`client/src/demo/tours.js`)
- List ACL (`scopeFilters`), assign notifications, medical gates, `/app/*` 404
- Parity QA: run `node scripts/parity-qa.mjs` when API + Mongo are healthy

---

## 2. Architecture

```text
┌─────────────────────┐     /api/* proxy      ┌──────────────────────┐
│  React (Vite :5180) │ ───────────────────▶  │  Express (:5000)     │
│  pages + contexts   │   Bearer JWT          │  routes → services   │
│  axios client.js    │ ◀───────────────────  │  Mongoose models     │
└─────────────────────┘   {success,message,   └──────────┬───────────┘
                          data}                          │
                                                         ▼
                                              ┌──────────────────────┐
                                              │  MongoDB carepilot   │
                                              └──────────────────────┘
                                                         │
                                              Optional: Gemini API
                                              (rules fallback if off)
```

### Request shape

- Client: `Authorization: Bearer <token>`
- Success: `{ "success": true, "message": "...", "data": { ... } }`
- Error: `{ "success": false, "message": "...", "errors": { field: "..." } }`
- **IDs:** always send Mongo ObjectIds as **strings** from the client

### Layering (server)

| Layer | Path | Responsibility |
|-------|------|----------------|
| Routes | `server/src/routes/` | HTTP, auth roles, call services |
| Services | `server/src/services/` | Business rules, Gemini/rules |
| Models | `server/src/models/` | Mongoose schemas |
| Middleware | `server/src/middleware/` | `authenticate`, `requireRoles`, errors |
| Utils | `server/src/utils/` | jwt, gemini, response, **`scopeFilters.js`** (list ACL) |
| Config | `server/src/config/` | `env`, `db`, disclaimer constant |

### Layering (client)

| Layer | Path | Responsibility |
|-------|------|----------------|
| Pages | `client/src/pages/` | Screens per route |
| API | `client/src/api/client.js` | All REST calls |
| Context | `client/src/context/` | Auth, Theme, Toast, DemoTour |
| Nav | `client/src/utils/roleHome.js` | Home path, primary/more nav, cards |
| Demos | `client/src/demo/tours.js` | Guided tour definitions |

---

## 3. Repository map

```text
CarePilot-MERN/
├── README.md
├── docs/
│   ├── README.md
│   ├── CarePilot_Client_Demo.pptx     ← role-wise screenshare PPT
│   ├── CAREPILOT_CLIENT_DEMO.md       ← presenter click script
│   ├── CAREPILOT_PRODUCT_GUIDE.md     ← complete product reference
│   ├── CAREPILOT_KT_GUIDE.md          ← this file
│   ├── CAREPILOT_QA_GUIDE.md          ← test checklist
│   └── CAREPILOT_SMTP_SETUP.md        ← email / SMTP
├── scripts/
│   └── parity-qa.mjs                  ← acceptance harness
├── client/
│   ├── index.html                     ← early theme boot
│   ├── vite.config.js                 ← port 5180 + /api proxy
│   └── src/
│       ├── App.jsx                    ← routes + role gates
│       ├── index.css                  ← theme tokens + light remaps
│       ├── api/client.js
│       ├── components/                ← AppLayout, demos, modals
│       ├── context/
│       ├── demo/tours.js
│       ├── pages/                     ← one file per major screen
│       └── utils/roleHome.js
└── server/
    ├── .env.example
    ├── package.json                   ← `dev`, `seed`
    └── src/
        ├── index.js                   ← mount all routers
        ├── config/
        ├── middleware/
        ├── models/                    ← 17 collections
        ├── routes/
        ├── services/
        ├── seeds/seed.js
        └── utils/                     ← jwt, gemini, response, scopeFilters
```

### Mongo collections (models)

| Model file | Collection (approx) | Used by |
|------------|---------------------|---------|
| `User.js` | users | Auth, roles |
| `Patient.js` | patients | Profiles |
| `Doctor.js` | doctors | Roster + hours + fee |
| `HealthInterview.js` | healthinterviews | Symptoms intake |
| `LifestyleAnalysis.js` | lifestyleanalyses | AI lifestyle |
| `SpecialistRecommendation.js` | specialistrecommendations | Department routing |
| `Assignment.js` | assignments | Patient ↔ doctor |
| `Appointment.js` | appointments | Visits |
| `Prescription.js` | prescriptions | Draft / issued / cancelled |
| `PharmacyMedicine.js` | pharmacymedicines | Stock catalog |
| `PharmacyOrder.js` | pharmacyorders | Orders / dispense |
| `StockRequest.js` | stockrequests | Medical → admin |
| `Payment.js` | payments | Pending / paid / failed |
| `Notification.js` | notifications | Inbox + toast channels |
| `FollowUp.js` | followups | Reminders |
| `MedicalReport.js` | medicalreports | Uploads + summary |
| `PasswordReset.js` | passwordresets | Reset tokens |

---

## 4. Conventions (must follow)

1. **Roles:** `patient` | `doctor` | `medical` | `admin` | `navigator`  
2. **Never diagnose** — suggest department / lifestyle / explain only  
3. **Disclaimer** from `server/src/config/constants.js` → return on AI payloads; show in UI  
4. **Care Agent never auto-assigns** — requires `confirm_doctor_id` from admin/navigator  
5. **Assign → notify** patient + doctor via `deliverToUser`  
6. **String IDs** in JSON bodies and query params  
7. **List ACL:** use `applyPatientIdScope` / `applyDoctorIdScope` — never trust raw `patient_id` / `doctor_id` alone for patients/doctors  
8. **Theme:** `data-theme="light|dark"` on `<html>`; prefer `var(--cp-*)` or remapped slate classes  
9. **Gemini optional** — `isGeminiConfigured()` + rules path in each AI service  
10. **Payments:** create pending on visit complete / pharmacy fulfill; patient simulates pay; **medical forbidden**  
11. **Medical** may view interviews; **must not** create interviews  

---

## 5. Auth & session flow

```text
Login form → POST /api/auth/login
  → { token, user }
  → AuthContext stores token + user
  → axios interceptor attaches Bearer
  → ProtectedRoute checks isAuthenticated (+ optional roles)
  → RoleHomeRedirect → homePathForRole(role)
```

| Role | Default landing |
|------|-----------------|
| doctor | `/app/doctor-dashboard` |
| medical | `/app/pharmacy` |
| patient / admin | `/app/home` |

Also: register patient, forgot/reset password, `GET /api/auth/me`, logout clears client token.

**KT tip:** If pages flash “Checking session…”, AuthContext is still resolving `me` / stored token.

---

## 6. End-to-end flows (all modules)

### Flow A — Patient symptom intake → suggest & book

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Patient | `/app/health-interviews/new` | — |
| 2 | Patient | Speak symptoms (Chrome/Edge) or type | — |
| 3 | Patient | Fill lifestyle fields → Submit | `POST /api/health-interviews` |
| 4 | Patient | Redirect → **Suggest & book** | `GET .../:id/suggest-doctors` |
| 5 | Patient | Auto-book or Manual book | `POST .../:id/book-suggestion` |
| 6 | System | Assignment (self-allow) + appointment (`health_interview_id`) | `assignDoctor`, `bookAppointment` |
| 7 | UI | List/detail show **Doctor booked** | `GET /api/health-interviews` (extras) |
| 8 | Anyone with access | Analyze lifestyle / specialist | `POST .../lifestyle-analysis`, `.../specialist-recommendation` |

**Rules:** Suggest list is **department-only** (no all-doctors fallback). Gemini-first; rules if Gemini fails. Medical may view interviews but cannot create (403).

**Key files:** `HealthInterviewFormPage.jsx`, `InterviewSuggestBookPage.jsx`, `interviewSuggestBookService.js`, `doctorMatchService.js`, `specialistRecommendationService.js`, `healthInterviewService.js`

---

### Flow B — Care Navigation Agent + confirm doctor

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Admin | Open interview via **View detail** | `GET /api/health-interviews/:id` |
| 2 | Admin | Run Care Agent | `POST /api/ai/care-agent/interviews/:id/run` `{}` |
| 3 | System | Steps: analyze → suggest department/doctors → needs_confirm | — |
| 4 | Admin | Select doctor → Confirm | same endpoint with `{ confirm_doctor_id }` **or** `POST /api/assignments` |
| 5 | System | Creates `Assignment` (active); **notifies patient + doctor** | `assignmentService.assignDoctor` |
| 6 | UI | Shows **Doctor assigned** badge; Suggest & book banner still available | `GET /api/assignments/active?patient_id=` |
| 7 | UI | Slot hints become Book links | `/app/appointments/book?doctor_id&date&scheduled_at` |

**Rules:** Only `admin` / `navigator` can confirm Care Agent. Prefer patient **Suggest & book** for the happy path; Care Agent for complex / unbooked cases. Doctor must have linked `User`. Agent never silent auto-assigns.

**Key files:** `HealthInterviewDetailPage.jsx`, `careNavigationAgentService.js`, `assignmentService.js`, `routes/ai.js`

---

### Flow B2 — Doctor desk: symptoms & details

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Doctor | `/app/doctor-dashboard` | `GET /api/doctor-dashboard` |
| 2 | Doctor | Select patient | `GET /api/doctor-dashboard/patient-workspace?patient_id=` |
| 3 | UI | Patient details + **Latest symptoms & intake** + recent forms + briefing | — |
| 4 | Doctor | Open full form / Symptoms list | `GET /api/health-interviews/:id` |

**Key files:** `DoctorDashboardPage.jsx`, `doctorDashboardService.js`

---

### Flow C — AI Lab (routing scoreboard)

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Admin/Doctor | `/app/ai-lab` | `GET /api/ai/routing-eval/cases` |
| 2 | Admin/Doctor | Run evaluation | `POST /api/ai/routing-eval` |
| 3 | UI | Shows Rules % / Gemini % vs gold cases | — |

**Key files:** `AiLabPage.jsx`, `routingEvalService.js`

---

### Flow D — Book & manage appointment

| Step | Actor | UI | API |
|------|-------|----|-----|
| 0 | Patient | Prefill preference | `GET /api/assignments/mine` |
| 0b | Anyone | Care Agent / deep link | Query: `doctor_id`, `date`, `scheduled_at` / `slot` |
| 1 | Patient/Admin | `/app/appointments/book` | `GET /api/appointments/slots?doctor_id&date` |
| 2 | Actor | Pick available slot | `POST /api/appointments` `{ patient_id, doctor_id, scheduled_at }` |
| 3 | Actor | Cancel if needed | `POST /api/appointments/:id/cancel` |
| 4 | Doctor/Admin | Complete visit | `POST /api/appointments/:id/complete` |
| 5 | Doctor/Admin | Mark no-show | `POST /api/appointments/:id/no-show` |

**Side effect on complete:** creates **Doctor fee** (`bill_type: doctor_fee`) pending payment + notifications; optional discussion rewrite + revisit follow-ups.

**List ACL:** `listAppointments` uses `applyDoctorIdScope` + `applyPatientIdScope`.

**Key files:** `AppointmentBookPage.jsx`, `AppointmentsPage.jsx`, `VisitAttendanceModal.jsx`, `appointmentService.js`, `paymentService.js`, `scopeFilters.js`

---

### Flow E — Doctor desk briefing + Rx

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Doctor | `/app/doctor-dashboard` | `GET /api/doctor-dashboard` |
| 2 | Doctor | Select patient | `GET /api/doctor-dashboard/patient-workspace?patient_id&doctor_id` |
| 3 | Doctor | Refresh briefing | `POST /api/doctor-dashboard/patient-workspace/briefing` |
| 4 | Doctor | Complete visit (modal) | complete + optional rewrite endpoints |
| 5 | Doctor | New prescription | `POST /api/prescriptions` (draft) |
| 6 | Doctor | Issue | `POST /api/prescriptions/:id/issue` |
| 7 | Patient/Doctor | Explain + TTS | `POST /api/prescriptions/:id/explain` |

**Access:** Doctor sees assigned + appointment-linked patients only. List endpoints refuse foreign `patient_id`.

**Key files:** `DoctorDashboardPage.jsx`, `PrescriptionFormPage.jsx`, `doctorDashboardService.js`, `prescriptionService.js`

---

### Flow F — Medical Give (dispense)

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Medical | Pharmacy → Give / Prescription status | `GET /api/pharmacy/dispense-status` |
| 2 | Medical | Select issued Rx, quantities | `POST /api/pharmacy/dispense` `{ prescription_id, ... }` |
| 3 | System | Creates order, decrements stock, pending payment, notifies | — |

Statuses: `not_given` | `partial` | `given`.

**Also:** Medical may **View detail** on symptom forms; `POST /api/health-interviews` returns 403 for medical.

**Key files:** `PharmacyPage.jsx`, `pharmacyService.js` (`dispenseFromPrescription`), `healthInterviewService.js`

---

### Flow G — Patient Rx-only order

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Patient | Pharmacy / Order medicines | `GET /api/pharmacy/orderable?prescription_id=` |
| 2 | Patient | Add prescribed lines → Order | `POST /api/pharmacy/orders` |
| 3 | Medical/Admin | Fulfill | `POST /api/pharmacy/orders/:id/fulfill` |

---

### Flow H — Stock request → admin approve

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1 | Medical | Stock → Request | `POST /api/pharmacy/stock-requests` |
| 2 | System | Notify admins | notifications |
| 3 | Admin | Pharmacy → Stock requests → Approve | `POST /api/pharmacy/stock-requests/:id/approve` |
| 4 | System | Adds/updates medicine stock; notify medical | — |
| Alt | Admin | Reject | `POST .../:id/reject` |

**Medical cannot invent catalog medicines without approval.**

---

### Flow I — Payments (two bill types)

| Step | Actor | UI | API |
|------|-------|----|-----|
| 1a | System | After visit **completed** | `Payment` `bill_type: doctor_fee` pending |
| 1b | System | After pharmacy **Give** / fulfill | `Payment` `bill_type: medicine_fee` pending |
| 2 | Patient | `/app/payments` | `GET /api/payments/payable`, `GET /api/payments` |
| 3 | Patient | Pay UPI/card/cash | `POST /api/payments/simulate` |
| 4 | Admin/Doctor | Payments board | `GET /api/payments?status=` (scoped for doctor) |

**UI badges:** Doctor fee · Medicine fee. **Not at booking.** Forbidden for medical (403).

---

### Flow J — Notifications & follow-ups

| Step | Actor | UI | API |
|------|-------|----|-----|
| — | System | Assign / pay / stock / visit actions create inbox rows | `notificationService.deliverToUser` |
| 1 | User | `/app/notifications` | list / read / read-all |
| 2 | Doctor/Patient | `/app/follow-ups` | create / complete / cancel |
| 3 | System | Medicine reminders / appointment reminders | generate endpoints under `/api/follow-ups` |

Channels: `toast` | `email` | `sms` | `in_app` (email/SMS are mock previews).

**Assign confirm** sends urgent in-app to patient (“Doctor assigned”) and doctor (“New patient assignment”).

---

### Flow K — Reports & journey & analytics & dashboard

| Feature | UI | API |
|---------|----|-----|
| **Lab reports only** (PDF/images) | `/app/reports` | `/api/reports` — doctor sees prior labs only if referred (`DoctorReferral`) |
| **Prescription scan** (images/PDF/DOC) | `/app/prescriptions/new` | `POST /api/prescriptions/upload-scan` (+ extract → draft) |
| Care report PDF (by symptom) | Journey download | `GET /api/journey/care-report` → `by_symptoms[]` |
| Patient journey timeline | `/app/journey` | `/api/journey` · `/api/journey/progress` |
| Analytics (charts + overview) | `/app/analytics` | `/api/analytics/report` |
| System status | `/app/integration` | `/api/integration/status` |

### Flow K2 — Doctor referral (suggest & book)

| Step | Actor | Detail |
|------|-------|--------|
| 1 | Doctor | Desk → Suggest another doctor | `GET /api/referrals/suggestable-doctors?patient_id=` |
| 2 | Doctor | Pick doctor + optional slot | `POST /api/referrals` `{ patient_id, to_doctor_id, scheduled_at?, reason }` |
| 3 | System | Creates `DoctorReferral`, active `Assignment`, optional appointment; notifies target doctor + patient + admins |
| 4 | Referred MD | Prior lab reports unlocked on desk / reports list |

**Key files:** `DoctorReferral.js`, `referralService.js`, `routes/referrals.js`, `SuggestDoctorModal.jsx`, `reportService.js` (ACL)

---

### Flow L — Guided demos

| Step | Detail |
|------|--------|
| Entry | ▶ Demo |
| Filter | `listDemoToursForRole(role)` in `tours.js` |
| Runtime | `DemoTourContext` + `DemoTourOverlay` |
| Full tour | May switch among demo accounts; includes **book prefill** step |
| Role tours | Stay on current login; medical includes view-only forms |

---

## 7. Role → screen matrix

| Screen | Patient | Doctor | Medical | Admin |
|--------|:-------:|:------:|:-------:|:-----:|
| Home | ✓ | ✓ | ✓ | ✓ |
| Doctor desk | | ✓ | | ✓ |
| Patients | ✓ (self/list) | ✓ | ✓ read | ✓ |
| Doctors | ✓ find | | | ✓ CRUD |
| Symptoms / interviews | ✓ create + **suggest & book** | ✓ view + desk intake | ✓ **view only** | ✓ + Care Agent |
| AI Lab | | ✓ | | ✓ |
| Visits / Book | ✓ suggest-book + classic | ✓ | | ✓ |
| Prescriptions | ✓ view | ✓ issue | ✓ list | ✓ |
| Pharmacy | ✓ orderable | limited | ✓ desk | ✓ inventory + approve |
| Payments | ✓ Doctor/Medicine fee | ✓ scoped | ✗ | ✓ board |
| Ask AI | ✓ self | ✓ assigned | ✓ Rx/stock | ✓ full |
| Reports / Journey / Follow-ups / Messages | ✓ | ✓* | ✓* | ✓ |
| Analytics / Integration / Dashboard | ✓ overview | ✓ | | ✓ |

\*Scope varies by role ACL in services (`scopeFilters` + `doctorAccessiblePatientIds`).

---

## 8. API cheat sheet

### Auth
- `POST /api/auth/login` `{ email, password }`
- `POST /api/auth/register` (patient)
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `POST /api/auth/forgot-password` / `reset-password`

### Core clinical
- Patients / Doctors: REST CRUD under `/api/patients`, `/api/doctors`
- Interviews: `/api/health-interviews` + nested lifestyle / specialist (**medical cannot POST create**)
- Suggest & book: `GET /api/health-interviews/:id/suggest-doctors`, `POST /api/health-interviews/:id/book-suggestion`
- Care Agent: `POST /api/ai/care-agent/interviews/:id/run`
- Assignments: `GET /api/assignments/suggestions/:interviewId`, `POST /api/assignments`, `GET /api/assignments/mine`, `GET /api/assignments/active?patient_id=`
- Assistant: `POST /api/assistant/chat`
- Appointments: `/api/appointments` (+ slots, complete, no-show, rewrite)
- Doctor desk: `/api/doctor-dashboard`
- Prescriptions: `/api/prescriptions` (+ issue, cancel, explain, **upload-scan**)
- Referrals: `/api/referrals` (+ suggestable-doctors, patient list)

### Pharmacy & money
- `/api/pharmacy/medicines|stock|orders|orderable|dispense|dispense-status|stock-requests`
- `/api/payments` (+ payable, simulate) — **not medical**

### Engagement & ops
- `/api/notifications`, `/api/follow-ups`, `/api/journey` (+ care-report, progress), `/api/reports`
- `/api/analytics/report`, `/api/dashboard`, `/api/integration/status`
- `/api/ai/routing-eval`, `/api/ai/routing-eval/cases`
- `/api/health`

Client wrappers: `client/src/api/client.js`.  
ACL helpers: `server/src/utils/scopeFilters.js`.

---

## 9. Seed data

Command: `cd server && npm run seed`

Creates:

- Demo users (admin, patient, doctor, medical + 4 specialists)
- Patient / doctor profiles linked to users
- Pharmacy medicines (including low-stock samples for stock-request demos)
- Sample interview data as needed

Re-run seed when demo DB is messy (idempotent-style upsert patterns in `seeds/seed.js`).

---

## 10. Local runbook

```powershell
# 1. MongoDB must be running on 27017

# 2. API
cd E:\Self\CarePilot-MERN\server
# edit .env if needed
npm run seed
npm run dev

# 3. UI
cd E:\Self\CarePilot-MERN\client
npm run dev
# open http://localhost:5180

# 4. Optional QA
cd E:\Self\CarePilot-MERN
node scripts/parity-qa.mjs
```

### Env checklist

- [ ] `MONGODB_URI` reachable  
- [ ] `JWT_SECRET` set  
- [ ] `CLIENT_ORIGIN=http://localhost:5180`  
- [ ] `GEMINI_API_KEY` optional  

---

## 11. Testing & QA

| Type | How |
|------|-----|
| Smoke | Login 4 roles; open home/desk/pharmacy |
| Parity | `node scripts/parity-qa.mjs` (**29/29**) |
| ACL smoke | As patient/doctor, list with foreign `patient_id` → expect **403** |
| Integration UI | Admin → System status |
| Theme | Toggle Light/Dark on slate-heavy pages (Pharmacy, Analytics) |
| AI off | Empty `GEMINI_API_KEY` → rules sources still work |

Acceptance criteria (from rebuild prompt §13): login 4 roles; Care Agent confirm; AI Lab Rules %; doctor briefing + complete + Rx; medical give + stock approve; patient pay; demo role filter; disclaimers; Gemini optional. Plus post-parity: assign notify, book prefill, medical payment/interview gates.

---

## 12. Common bugs & fixes

| Bug | Cause | Fix |
|-----|-------|-----|
| Validation `NaN` / invalid ObjectId | `Number(id)` in client | Always `String(id)` |
| Care Agent assign fails | Doctor without user login | Create doctor with email+password |
| Book not prefilled | No active assignment / no query params | Confirm assign, or open slot-hint link |
| Doctor sees foreign patient via `?patient_id=` | Missing scopeFilters | Ensure list* uses `applyPatientIdScope` |
| Medical payment / create interview 403 | Role gates | Expected |
| Doctor 403 on complete | Appointment belongs to another doctor | Complete as owning doctor or admin |
| Empty pharmacy give list | No **issued** Rx | Doctor must Issue (not leave draft) |
| Pending pay missing | Visit not completed / order not fulfilled | Complete or fulfill first |
| Light mode unreadable | Hard-coded slate without remap | Use `--cp-*` or ensure class is in `index.css` remaps |
| CORS errors | Wrong origin | Match `CLIENT_ORIGIN` to Vite port |

---

## 13. Where to change what

| If you want to… | Start here |
|-----------------|------------|
| Add a nav link | `utils/roleHome.js` + `App.jsx` route |
| Add API endpoint | `routes/*.js` + `services/*.js` + `api/client.js` |
| Change AI prompt / rules | matching `*Service.js` + `utils/gemini.js` |
| Change demo script | `client/src/demo/tours.js` |
| Change list ACL | `server/src/utils/scopeFilters.js` + list* in services |
| Assign notifications | `server/src/services/assignmentService.js` |
| Book prefill UI | `client/src/pages/AppointmentBookPage.jsx` |
| Change theme colors | `client/src/index.css` `:root` / `[data-theme]` |
| Change seed users | `server/src/seeds/seed.js` |
| Change disclaimer text | `server/src/config/constants.js` |

---

## 14. KT session agenda (90 minutes)

| Time | Topic |
|------|-------|
| 0–10 | Pitch, safety, roles, demo logins |
| 10–25 | Run full happy path live (Flows A→I) — show notify + book prefill |
| 25–40 | Repo walk: client pages vs server services + scopeFilters |
| 40–55 | Care Agent + AI Lab + Gemini off |
| 55–70 | Pharmacy give + stock request + payments ACL |
| 70–80 | Theme, demos (`tours.js`), integration status, parity-qa |
| 80–90 | Q&A, open bugs, ownership |

---

## 15. Handoff checklist

- [ ] Can start API + UI and login all 4 roles  
- [ ] Can run Care Agent confirm and see assignment **+ notifications**  
- [ ] Can book with **prefilled** doctor / slot-hint link  
- [ ] Can complete visit and issue Rx as doctor  
- [ ] Can Give medicines as medical  
- [ ] Medical can **View detail** on interviews; cannot create; cannot pay  
- [ ] Can approve stock request as admin  
- [ ] Can pay pending as patient  
- [ ] Can run AI Lab and see Rules %  
- [ ] Can toggle light/dark without washed-out pages  
- [ ] Can run `node scripts/parity-qa.mjs` green (**29/29**)  
- [ ] Knows where disclaimer, Gemini fallback, `tours.js`, and `scopeFilters.js` live  

---

**End of KT guide.** Product: [`CAREPILOT_PRODUCT_GUIDE.md`](./CAREPILOT_PRODUCT_GUIDE.md) · Client demo: [`CAREPILOT_CLIENT_DEMO.md`](./CAREPILOT_CLIENT_DEMO.md).
