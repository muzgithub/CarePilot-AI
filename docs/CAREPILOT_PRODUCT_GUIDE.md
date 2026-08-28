# CarePilot AI — Product Guide (complete)

**Developed by Muzaffar Ahmed**

**Stack:** MongoDB · Express · React (Vite) · Node.js  
**Story:** Sick → Suggest → Book → Visit → Rx → Medicine → Pay  
**(Extras):** EN/HI/TA · symptom-grouped care PDF · invoice PDF · lab vs Rx upload · doctor suggest & book · referral unlocks prior labs  

**Safety:** CarePilot is a **care navigator** — **not a medical diagnosis**.

This is the single product reference (replaces older Master / Requirements / Workflow docs).

| Companion | Use |
|-----------|-----|
| [`CarePilot_Client_Demo.pptx`](./CarePilot_Client_Demo.pptx) | Role-wise client screenshare PPT (full flow) |
| [`CAREPILOT_CLIENT_DEMO.md`](./CAREPILOT_CLIENT_DEMO.md) | Live click / say script |
| [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md) | Engineering / APIs |
| [`CAREPILOT_QA_GUIDE.md`](./CAREPILOT_QA_GUIDE.md) | Test checklist |
| [`CAREPILOT_SMTP_SETUP.md`](./CAREPILOT_SMTP_SETUP.md) | Email / SMTP |

---

## 1. What it is

CarePilot helps clinics route a sick patient to the **right department and doctor**, then runs the clinic loop: visit → prescription → pharmacy Give → **Doctor fee** + **Medicine fee**.  
AI suggests departments and wording; humans confirm care. Gemini is preferred; **rules** fall back automatically (`source: gemini | rules`).

---

## 2. How to run

**Need:** Node 20+, MongoDB at `mongodb://127.0.0.1:27017`

```powershell
# Terminal 1 — API
cd E:\Self\CarePilot-MERN\server
copy .env.example .env   # first time
npm install
npm run seed
npm run dev

# Terminal 2 — UI
cd E:\Self\CarePilot-MERN\client
npm install
npm run dev
```

| URL | Purpose |
|-----|---------|
| http://localhost:5180 | UI (Vite proxies `/api` → `:5000`) |
| http://localhost:5000/api/health | API health (`status: ok`, `database: connected`) |

**Env (server):** `PORT`, `MONGODB_URI`, `JWT_*`, `CLIENT_ORIGIN`, optional `GEMINI_API_KEY` / `GEMINI_MODEL`, SMTP keys (see SMTP doc).

**Parity QA:** `node scripts/parity-qa.mjs` from repo root.

---

## 3. Demo accounts

Password for all: **`Password@123`**

| Role | Email |
|------|--------|
| Patient | `patient@carepilot.local` |
| Doctor (GM) | `doctor@carepilot.local` |
| Specialists | `pulm@` · `cardio@` · `ent@` · `ortho@` `@carepilot.local` |
| Medical | `medical@carepilot.local` |
| Admin | `admin@carepilot.local` |
| Admin (Gmail) | `muzafarahmed840@gmail.com` (after seed) |

Seeded demos are **email-verified**. New register → verify email first (link via SMTP or debug token if SMTP off).

---

## 4. Roles, homes & primary nav

| Role | Home | Primary nav (priority order; More after) |
|------|------|-------------------------------------------|
| Patient | `/app/home` | Home · Symptoms · Visits · Medicines · Payments · **More** |
| Doctor | `/app/doctor-dashboard` | Doctor desk · Visits · Medicines · Patients · Symptoms · **More** |
| Medical | `/app/pharmacy` | Pharmacy · Prescriptions · Patients · Symptoms · **More** |
| Admin | `/app/home` | **Today board** · Patients · Visits · Payments · Doctors · **More** |

**Languages:** English · Hindi · Tamil (header / landing / login).  

**Uploads (separate):** Lab → `/app/reports` · Prescription scan → `/app/prescriptions/new`.  

**Referral:** Doctor desk → Suggest another doctor (+ optional book). Referred doctor sees prior lab reports.  

**Patient PDF:** Journey → care report **grouped by symptom** (visits + medicines per episode).

**Header:** ▶ Demo · 🔔 notifications · name (role) · ☀/🌙 theme · Log out · floating **Ask AI**

---

## 5. Master clinic flow

1. **Sick** — Patient: Tell your symptoms (type or Speak — Chrome/Edge). Submit.  
2. **Suggest** — Suggested department + **doctors in that department only**. Source badge gemini/rules.  
3. **Book** — Auto-book next slot or Manual book → **Doctor booked** (else Suggest & book stays).  
4. **Doctor** — Desk: patient details + Latest symptoms & intake → Complete visit → **Doctor fee** → Issue Rx (or **Upload prescription scan** on New Rx).  
5. **Optional referral** — Desk → **Suggest another doctor** (+ book). Referred MD unlocks **prior lab reports**.  
6. **Medicine** — Medical: Pharmacy Give → **Medicine fee** + stock down.  
7. **Pay** — Patient: Payments → both fees · **Invoice PDF** · Journey → **care report PDF grouped by symptom**.

**Uploads (separate):** Lab = `/app/reports` · Prescription scan = `/app/prescriptions/new` (images/PDF/DOC + extract).

**Optional Admin:** Care Agent on symptom detail → human **Confirm** assign (never silent). AI Lab scoreboard. Inventory + stock asks. Care / payment reminders. Today board.

**Demo tip:** cough + wheeze often → Pulmonology → use `pulm@` on doctor desk.

---

## 6. Two bills

| Bill | When created | Who pays |
|------|----------------|----------|
| `doctor_fee` | Visit **completed** (not at booking) | Patient / Admin |
| `medicine_fee` | Pharmacy **Give** after Issue Rx | Patient / Admin |

Medical **cannot** open Payments (blocked / redirected).

---

## 7. AI & safety

- Gemini-first: department suggest, lifestyle, Care Agent, briefing, visit rewrite, Rx explain, Ask AI.  
- Missing key / error / 429 → **rules fallback**.  
- Never diagnose; disclaimer on AI surfaces.  
- Ask AI is **role-scoped** (patient own care · doctor assigned · medical Rx/stock · admin full).  
- Speak symptoms = browser speech-to-text, not Gemini.

---

## 8. Email / notifications

- Header **🔔** + Messages inbox always work.  
- Without `SMTP_PASS`: emails **mock-logged** on server.  
- With Gmail App Password: verify, forgot/reset, book, payment, admin reminders (see [`CAREPILOT_SMTP_SETUP.md`](./CAREPILOT_SMTP_SETUP.md)).

---

## 9. RBAC highlights

- Medical: view symptoms OK; **no** create interview / Suggest & book CTA; **no** payments.  
- Doctors: assigned / visit patients only; need User login to be bookable.  
- **Prior labs:** unlocked for a doctor only after an incoming referral (`DoctorReferral`).  
- Patient pharmacy = **prescribed lines only**.  
- List APIs use server `scopeFilters` — query params cannot escalate.  
- Unknown `/app/*` → 404.

---

## 10. In-app demos (▶ Demo)

Defined in `client/src/demo/tours.js`:

| Tour | Who sees it |
|------|-------------|
| **Full story (all roles)** | Admin / navigator / guest — switches patient → pulm → medical → patient → admin |
| Patient / Doctor / Medical / Admin | Own short tour |

Password stays `Password@123`. Cough/wheeze path uses **pulm@** in the full story.

---

## 11. Client screenshare (8–10 min)

1. Open PPT + this guide’s companion [`CAREPILOT_CLIENT_DEMO.md`](./CAREPILOT_CLIENT_DEMO.md) + `:5180`.  
2. Pattern: EXPLAIN slide → Alt+Tab LIVE → click → next.  
3. Path: Patient book → Doctor complete+Rx / suggest doctor / Rx scan → Medical Give → Patient pay + symptom care PDF → Admin Today board.

Backup: ▶ Demo → Full story.
