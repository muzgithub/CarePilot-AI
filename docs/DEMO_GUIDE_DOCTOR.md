# CarePilot AI — Doctor Role Demo Guide

**Demo Accounts:**
- General Medicine: `doctor@carepilot.local`
- Pulmonology Specialist: `pulm@carepilot.local`
- **Password:** `Password@123`  
**Access Mode:** Read-only in demo mode.

---

## Purpose of the Doctor Portal
The Doctor Portal gives clinicians a focused workspace to review patient symptoms before a visit, manage today's appointments, refer patients to other specialists, issue digital or scanned prescriptions, and review lab reports.

---

## Step-by-Step Walkthrough

### 1. Doctor Desk (`/app/doctor-dashboard`)
- Select any assigned patient to view their profile, **latest symptom intake**, and **AI patient briefing**.
- Review lab reports uploaded by the patient (with referral-based access control for prior doctors' labs).
- Click **Suggest another doctor** to refer a patient to another specialist department and optionally book their appointment slot.

### 2. Visits, Attendance & Waiting Queue (`/app/appointments`)
- Switch between **List**, **Calendar**, and **Waiting Queue** views for any date.
- Mark scheduled appointments as **Patient attended** (with discussion summary and optional revisit date) or **Not attended**.
- Completing a visit creates the Doctor Consultation Fee and can jump straight to **Issue Rx**.

### 3. Digital & Scanned Prescriptions (`/app/prescriptions`, `/app/prescriptions/new`)
- Create a structured prescription by selecting medicines from live pharmacy stock, setting dosage, quantity, frequency, and duration.
- **Upload Scanned Rx**: Upload a photo, PDF, or document of a handwritten prescription; CarePilot's OCR pipeline (Gemini Vision → Groq Vision → Tesseract) extracts medicines into a draft for review before issuing.
- Save as **Draft** or click **Issue prescription** so Pharmacy can dispense it.

### 4. Patients & Care Journey (`/app/patients`, `/app/journey`)
- Browse assigned patients, inspect full profiles, view symptom-grouped timelines, and export care report PDFs.

### 5. Lab Reports (`/app/reports`)
- View lab PDFs and images for assigned patients.
- If a patient was referred by another doctor, prior lab reports are automatically unlocked.

### 6. Payments (`/app/payments`)
- Track consultation fees for completed visits, mark desk payments as received, and send payment reminders.

### 7. AI Scoreboard, Reminders & Analytics (`/app/ai-lab`, `/app/follow-ups`, `/app/analytics`)
- Review AI vs. rules routing accuracy in **AI Scoreboard**, manage follow-up reminders, and monitor clinical workload in **Analytics**.
