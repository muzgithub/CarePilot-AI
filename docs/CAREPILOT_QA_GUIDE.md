# CarePilot AI — QA Guide

**Developed by Muzaffar Ahmed**

Password: **`Password@123`**. Product: [`CAREPILOT_PRODUCT_GUIDE.md`](./CAREPILOT_PRODUCT_GUIDE.md). Demo: [`CAREPILOT_CLIENT_DEMO.md`](./CAREPILOT_CLIENT_DEMO.md).

## A. Boot

- [ ] `npm run seed` + server/client `npm run dev`  
- [ ] `GET /api/health` → ok  
- [ ] Language switcher on landing, login, and in-app (EN/HI/TA)  
- [ ] No “Skip to main content” link  

## B. Patient

- [ ] Nav priority: Home · Symptoms · Visits · Medicines · Payments · More  
- [ ] Journey bar Booked → Visit → Rx → Paid  
- [ ] Suggest & book → Auto-book  
- [ ] Visits: List / Calendar / Waiting queue · Reschedule  
- [ ] **Lab reports** only on `/app/reports` (PDF/images) · notifies  
- [ ] Journey → **Download care report PDF** · sections **grouped by symptom**  
- [ ] Pay → **Razorpay test** or staff **Mark received** · **Combined pay** banner  
- [ ] **Invoice PDF** downloads `.pdf` (EN/HI/TA labels match language)  
- [ ] Visits show **Fee pending / Paid** badge after complete  
- [ ] Staff **Remind** · guest pay link `/pay/:token` works without login  

## C. Doctor

- [ ] **Home Today board** (visits, pending fees, Rx queue)  
- [ ] Nav includes **Payments** · desk collect · Remind  
- [ ] Complete visit → Issue Rx guided path  
- [ ] Desk → **Suggest another doctor** · optional book slot · patient/doctor/admin notified  
- [ ] As referred doctor: **prior lab reports** visible; without referral: own-window only  
- [ ] `/app/prescriptions/new` → **Upload prescription scan** (image/PDF/DOC) · extract → draft  
- [ ] Lab upload remains on `/app/reports` only (not mixed with Rx)  

## D. Medical

- [ ] **Home Today board** · Pharmacy · Give → Medicine fee  
- [ ] **Payments** → desk collect (medicine + pending doctor fees)  

## E. Admin

- [ ] Today board first in nav  
- [ ] Pending fees / low stock / unread / queue  
- [ ] **Razorpay gateway** badge when keys in `.env`  
- [ ] One Analytics menu  
- [ ] Can suggest referral and upload lab/Rx  

## F. Ask AI

- [ ] Hints mention care PDF, referral, lab vs Rx, languages  

## G. Regression

- [ ] Theme · 🔔 · Demo tours (full + role)  
- [ ] RBAC walls still hold  
- [ ] `npm test` + `npm run test:qa` pass in CI  

## H. Automated

```powershell
npm test              # server unit tests
npm run test:qa       # parity QA (29+ checks)
cd client; npm run build
```
