# CarePilot AI — Complete Workflow (Click Paths)

Short, printable **how to walk every flow** in the MERN app.  
For product narrative see [`CAREPILOT_MASTER_GUIDE.md`](./CAREPILOT_MASTER_GUIDE.md).  
For engineering KT see [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md).

**URLs:** UI http://localhost:5180 · API http://localhost:5000  
**Password (all demos):** `Password@123`

---

## Before you start

1. MongoDB running  
2. `server` → `npm run seed` → `npm run dev`  
3. `client` → `npm run dev`  
4. Open login → use demo chips (Patient / Doctor / Medical / Admin)

---

## Workflow 1 — Full clinic loop (happy path)

### 1A. Patient — symptoms

1. Login `patient@carepilot.local`  
2. Home → **Tell your symptoms**  
3. Optional: **Speak symptoms** (Chrome/Edge)  
4. Fill duration + lifestyle → Submit  
5. List shows **View detail** on each form  

### 1B. Admin — Care Agent

1. Logout → login `admin@carepilot.local`  
2. **Symptom forms** → **View detail** on the new interview  
3. **Run Care Navigation Agent**  
4. Review department + suggested doctors  
5. Select doctor → **Confirm** (agent does not auto-assign)  
6. Confirm sends **in-app notifications** to patient + doctor  
7. **Slot hints** become Book links (`doctor_id`, `date`, `scheduled_at`)  
8. Optional: **More → AI scoreboard → Run evaluation** (see Rules %)

### 1C. Patient — book visit

1. Login patient (or follow a slot-hint link)  
2. **Visits → Book a visit**  
3. Assigned clinician is **prefilled** when no query doctor is set (`GET /api/assignments/mine`)  
4. Query params also prefill doctor / date / slot from Care Agent  
5. Choose available slot → Book  

### 1D. Doctor — visit + Rx

1. Login `doctor@carepilot.local` (or the specialist you assigned)  
2. Check **Messages** for “New patient assignment”  
3. **My desk** → select patient (only accessible patients)  
4. Read **AI briefing** (source gemini/rules) → optional Refresh  
5. **Complete visit** — notes, optional rewrite, revisit date  
6. **Medicines / New prescription** → add items → **Issue**

### 1E. Medical — Give

1. Login `medical@carepilot.local`  
2. **Pharmacy → Give medicines** (or Prescription status)  
3. Select issued Rx → set quantities → **Give**  
4. Status moves toward `given` / `partial`  
5. Optional: **More → Symptom forms → View detail** (read-only; no New form)

### 1F. Stock request (optional)

1. Still as medical → **Stock** → request restock / new  
2. Login admin → **Pharmacy → Stock requests → Approve**  
3. Medical gets notification  

### 1G. Patient — pay

1. Login patient → **Payments**  
2. See pending → choose UPI/card/cash → **Pay**  
3. Confirm success / history  
4. Note: **medical cannot** open payments / simulate pay  

### 1H. Close the loop

1. Patient → **Messages**, **My journey**  
2. Admin → **System status** (checks green)

---

## Workflow 2 — Patient-only day

| Step | Screen | Action |
|------|--------|--------|
| 1 | Home | Tell symptoms / Speak |
| 2 | Symptom forms | **View detail** on a saved form |
| 3 | Visits / Book | Prefill assigned doctor; book or cancel |
| 4 | Medicines | Open Rx → Explain → Listen (TTS) |
| 5 | Order medicines | Rx-only cart → Order |
| 6 | Payments | Pay pending |
| 7 | Reports | Upload lab file |
| 8 | Reminders / Journey / Messages | Review (incl. assignment alerts) |

---

## Workflow 3 — Doctor-only day

| Step | Screen | Action |
|------|--------|--------|
| 1 | Messages | See new assignment alerts |
| 2 | My desk | Today’s schedule + assigned list only |
| 3 | Workspace | Briefing refresh |
| 4 | Attendance | Complete or no-show |
| 5 | Prescriptions | Draft → Issue |
| 6 | AI scoreboard | Optional eval |
| 7 | Symptom forms | **View detail** for intake context |

---

## Workflow 4 — Medical-only day

| Tab / area | Action |
|------------|--------|
| Prescription status | Filter not_given / partial / given |
| Give medicines | Dispense issued Rx |
| Orders | Fulfill patient orders |
| Inventory / Stock | Adjust qty; create stock request |
| Symptom forms | **View detail** only (cannot create) |
| Messages | See approve/reject outcomes |
| Payments | **Not available** for medical |

---

## Workflow 5 — Admin-only day

| Area | Action |
|------|--------|
| Doctors | Create doctor **with email + password** |
| Symptom forms | **View detail** → Care Agent confirm → slot Book links |
| AI scoreboard | Run Rules vs Gemini |
| Pharmacy | Catalog CRUD; approve stock |
| Payments | Filter pending/paid; by patient / Rx |
| Analytics / Dashboard | Charts & KPIs |
| System status | Integration checklist |
| ▶ Watch demo | Full story (may switch accounts; includes book step) |

---

## Workflow 6 — Guided demos

1. Click **▶ Watch demo**  
2. Admin/guest: pick Full / Patient / Doctor / Admin / Medical  
3. Patient/Doctor/Medical: only their tour (auto-start)  
4. Follow coach panel steps  
5. Full story path: symptoms → Care Agent → score → doctors → **book** → desk → visit → Rx → give → stock → pay → analytics  

Tour source: `client/src/demo/tours.js`

---

## ACL checkpoints (say in demos)

- “Doctors only see **assigned** patients — list filters cannot be bypassed with `patient_id`.”  
- “Confirm assignment **notifies** patient and doctor.”  
- “Book links from Care Agent **prefill** doctor and slot.”  
- “Medical **views** intake but does not create forms or take payments.”  

## Safety checkpoints (say out loud in demos)

- “We suggest a **department**, not a disease.”  
- “Care Agent **waits for human confirm**.”  
- “Disclaimer is on every AI screen.”  
- “App works with Gemini **off** (rules fallback).”  

---

## Quick troubleshooting

| Issue | Try |
|-------|-----|
| No slots | Pick a weekday the doctor works; use tomorrow+ |
| Cannot confirm doctor | Doctor needs login user — create under Doctors |
| Book not prefilled | Confirm assignment first, or use a slot-hint link |
| Nothing to Give | Doctor must **Issue** the prescription |
| No pending pay | Complete visit or fulfill/give first |
| Medical sees 403 on payments | Expected — payments are patient/admin/doctor only |
| Empty DB | `cd server && npm run seed` |
| Unknown `/app/...` page | Shows **Page not found** (404) |

---

**Related:** Presentation script [`CAREPILOT_PRESENTATION.md`](./CAREPILOT_PRESENTATION.md)
