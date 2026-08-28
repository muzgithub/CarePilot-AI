# CarePilot AI — Client demo (screenshare + ▶ Demo)

**Developed by Muzaffar Ahmed**

**Latest full story:** EN/HI/TA · priority nav · journey + **symptom-grouped care PDF** · invoice PDF (multi-language) · **Razorpay + desk collect + guest pay link** · **Today board (admin/doctor/medical)** · lab vs Rx upload · doctor **suggest & book another doctor** · fee badges on visits.

| # | Open |
|---|------|
| 1 | [`CarePilot_Client_Demo.pptx`](./CarePilot_Client_Demo.pptx) — footer + **About this build** slide credit **Muzaffar Ahmed** |
| 2 | This file |
| 3 | http://localhost:5180 · **▶ Demo** |

Password: **`Password@123`** · Regenerate PPT: `python scripts/generate_client_demo.py`  
**Presentation credit:** every slide footer + title slide + **About this build** slide — **Developed by Muzaffar Ahmed**

---

## Setup

```powershell
cd E:\Self\CarePilot-MERN\server
npm run seed
npm run dev
```

```powershell
cd E:\Self\CarePilot-MERN\client
npm run dev
```

**Say once:** CarePilot navigates care — **not a medical diagnosis**.

---

## Screenshare (~14 min)

### Patient — `patient@carepilot.local`
1. Language **EN / हिन्दी / தமிழ்** (landing, login, app chrome, nav, key pages)  
2. Home journey: Booked → Visit → Rx → Paid  
3. Symptoms → Suggest & book → Auto-book  
4. Visits: List / Calendar / Waiting queue · Reschedule  
5. **Lab reports** (More / Home card) — PDF/images only — notifies admin, doctor, patient  
6. **Journey → Download care report PDF** — **grouped by symptom** (visits + medicines under each symptom episode)  
7. Pay → **Razorpay test checkout** or staff **Mark received** at desk · **Combined pay** when both fees pending  
8. **Invoice PDF** (`.pdf`, EN/HI/TA labels) · receipt email if SMTP configured  
9. Staff **Remind** includes one-click **guest pay link** (`/pay/:token`, no login)

### Doctor — `pulm@carepilot.local` or `doctor@carepilot.local`
1. **Home Today board** · Nav: Desk · Visits · Medicines · **Payments** · Patients  
2. Complete visit → Issue Rx · **Fee pending** badge on visits  
3. Desk → **Suggest another doctor** (+ optional book slot) → referred MD gets prior lab visibility  
4. **Payments** → Mark received · Remind (pay link in email)  
5. **New prescription** page: **Upload prescription scan** (images/PDF/DOC/DOCX) — separate from lab  
6. Lab page shows ACL note if not referred  

### Medical — `medical@carepilot.local`
**Home Today board** · Pharmacy · Give → Medicine fee · **Payments → desk collect** · stock requests  

### Admin — `admin@carepilot.local`
Today board first · **Razorpay gateway** (test keys in `.env`) · pay reminders · lab/Rx uploads · one Analytics  

**Story line:** Sick → Suggest → Book → Visit → (Suggest next doctor?) → Rx / scan → Medicine → **Pay (online or desk)** · Care PDF by symptom · EN/HI/TA

---

## Payments demo (Razorpay test)

| Step | Who | Action |
|------|-----|--------|
| 1 | Admin/Doctor/Medical | Complete visit + Issue Rx → Medical **Give** → pending fees appear |
| 2 | Patient | **Pay now** (Razorpay test card) or skip if staff collects |
| 3 | Staff | **Mark received** (cash/UPI/card) on Payments |
| 4 | Staff | **Remind** → email with guest pay link |
| 5 | Anyone | Open `/pay/:token` in incognito → pay without login |

`.env`: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (test keys). Webhook: `POST /api/payments/gateway/webhook`.

---

## Separate uploads

| What | Where | Formats |
|------|--------|---------|
| Lab report | `/app/reports` | PDF, images, text |
| Prescription scan | `/app/prescriptions/new` | Images, PDF, DOC/DOCX, TXT… |

---

## Referral ACL

- Doctor A suggests Doctor B (after visit) → optional book  
- Doctor B sees **previous doctors’ lab reports** only when referred  
- Without referral: only own-care-window reports  

---

## Primary nav priority

| Role | Order |
|------|-------|
| Patient | Home · Symptoms · Visits · Medicines · Payments |
| Doctor | Doctor desk · Visits · Medicines · **Payments** · Patients · Symptoms |
| Medical | Pharmacy · Prescriptions · **Payments** · Patients · Symptoms |
| Admin | Today board · Patients · Visits · Payments · Doctors |

---

## Ask AI

Knows: languages, symptom-grouped care PDF, invoice PDF, Razorpay/desk pay, guest pay link, Today board, lab vs Rx upload, suggest/book doctor, prior-report ACL, Complete→Rx.
