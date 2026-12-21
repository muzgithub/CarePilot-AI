# CarePilot AI — Complete Application Demo Guide (All Roles)

CarePilot AI is an end-to-end hospital care navigation and clinic ERP platform. It connects every step of a patient's care journey — from discovering the hospital online and sharing symptoms, to AI specialist matching, appointment booking, doctor consultation, digital or scanned prescriptions, pharmacy dispensing, online/desk payments, downloadable PDF reports, and admin operations.

> **Important Safety Note:** CarePilot AI is a care navigation and clinic workflow platform. It does **not** provide medical diagnoses. Always consult a licensed doctor for medical decisions.
>
> **Demo Mode Rule:** All `*@carepilot.local` demo accounts are **read-only**. Visitors can explore every screen, chart, and report safely without creating, editing, or deleting records.

---

## Demo Accounts Overview

| Role | Email | Password | Primary Starting Screen |
|---|---|---|---|
| **Patient** | `patient@carepilot.local` | `Password@123` | `/app/home` (Patient Home & Care Progress) |
| **Doctor** | `doctor@carepilot.local` | `Password@123` | `/app/doctor-dashboard` (Doctor Desk) |
| **Doctor (Pulmonology)** | `pulm@carepilot.local` | `Password@123` | `/app/doctor-dashboard` (Specialist Desk) |
| **Medical / Pharmacy** | `medical@carepilot.local` | `Password@123` | `/app/pharmacy` (Pharmacy Desk) |
| **Demo Admin** | `admin@carepilot.local` | `Password@123` | `/app/home` (Admin Today Board) |

---

## End-to-End Application Flow

```text
Public Website (/)
   → Patient Registers / Signs In (/login)
   → Shares Symptoms (/app/health-interviews/new)
   → AI Suggests Department & Books Visit (/app/health-interviews)
   → Uploads Lab Reports (/app/reports) & Tracks Visit (/app/appointments)
   → Doctor Reviews Intake on Doctor Desk (/app/doctor-dashboard)
   → Doctor Completes Visit & Issues Prescription (/app/prescriptions/new)
   → Pharmacy Dispenses Medicines & Generates Bill (/app/pharmacy)
   → Patient Pays Online or at Desk & Downloads Invoice PDF (/app/payments)
   → Patient Downloads Complete Care Report PDF (/app/journey)
   → Admin Monitors Today Board, Enquiries, Guest Bookings & Analytics (/app/home, /app/analytics)
```

---

## Stage-by-Stage Walkthrough

### 1. Public Hospital Website (`/`, `/about`, `/services`, `/doctors`, `/book`, `/contact`)
- Visitors can learn about the hospital, browse clinical departments and specialist doctors, book a **Guest Visit** without creating an account, or submit a contact enquiry.
- Supports **Light / Dark mode** and **English, Hindi, and Tamil** languages.
- Clicking **▶ Demo** in the header launches the guided interactive walkthrough at any time.

### 2. Patient Journey (`patient@carepilot.local`)
- **Home (`/app/home`)**: Shows the **Care Progress Bar** (`Booked → Visit → Medicines → Paid`) and quick action cards.
- **Symptoms (`/app/health-interviews/new`)**: Patients type or speak their symptoms. CarePilot routes them to the right department (Gemini AI with automatic rules fallback).
- **Visits (`/app/appointments`)**: View scheduled visits in **List**, **Calendar**, or **Waiting Queue** mode, and reschedule or cancel when needed.
- **Lab Reports (`/app/reports`)**: Upload lab PDFs/images; the clinic and assigned doctor are notified automatically.
- **Medicines & Pharmacy (`/app/prescriptions`, `/app/pharmacy`)**: View issued prescriptions, listen to voice playback, generate AI medicine explanations, and order medicines.
- **Payments (`/app/payments`)**: Pay consultation and medicine fees online (Razorpay) or at the clinic desk, and download **PDF invoices** in EN/HI/TA.
- **My Journey (`/app/journey`)**: Full timeline of care events with a downloadable **Care Report PDF** grouped by symptom episode.

### 3. Doctor Journey (`doctor@carepilot.local` / `pulm@carepilot.local`)
- **Doctor Desk (`/app/doctor-dashboard`)**: View assigned patients, latest symptom intake, AI patient briefing, and lab reports.
- **Specialist Referrals**: Suggest another specialist doctor directly from the Doctor Desk and optionally book their slot; patient, target doctor, and admin are notified.
- **Visits (`/app/appointments`)**: Mark patients as **Attended** or **Not attended**, record discussion summaries and revisit dates, and jump straight into issuing a prescription.
- **Prescriptions (`/app/prescriptions/new`)**: Write structured prescriptions from pharmacy stock **or** upload a photo/PDF of a handwritten prescription for automatic OCR extraction.
- **AI Scoreboard & Analytics (`/app/ai-lab`, `/app/analytics`)**: Review AI routing accuracy and clinical metrics.

### 4. Medical / Pharmacy Journey (`medical@carepilot.local`)
- **Pharmacy Desk (`/app/pharmacy`)**: Fulfill issued prescriptions, manage medicine inventory, monitor low-stock alerts, and dispense medicines (which automatically creates the Medicine Fee bill).
- **Prescriptions (`/app/prescriptions`)**: Review issued prescriptions ready for dispensing.
- **Payments (`/app/payments`)**: Collect medicine fees at the pharmacy desk (Cash / UPI / Card) and mark bills as received.
- **Patients & Symptoms (`/app/patients`, `/app/health-interviews`)**: View patient records and intake context (read-only).

### 5. Admin / Operations Journey (`admin@carepilot.local`)
- **Today Board (`/app/home`)**: Live operational overview — pending fees, low pharmacy stock, unread alerts, and today's waiting queue.
- **People & Visits (`/app/patients`, `/app/doctors`, `/app/appointments`)**: Manage patients, onboard doctors, and oversee clinic scheduling.
- **Website Leads (`/app/guest-bookings`, `/app/contact-enquiries`)**: Track guest appointment bookings and contact form enquiries from the public website.
- **Payments & Reminders (`/app/payments`, `/app/follow-ups`)**: Send payment reminders with guest pay links, collect desk payments, and track follow-ups.
- **Analytics & System Status (`/app/analytics`, `/app/ai-lab`, `/app/integration`)**: Monitor revenue, department load, AI routing performance, and live REST/DB/LLM health.

---

## Separate Role Guides
- [Patient Role Guide](./DEMO_GUIDE_PATIENT.md)
- [Doctor Role Guide](./DEMO_GUIDE_DOCTOR.md)
- [Medical / Pharmacy Role Guide](./DEMO_GUIDE_MEDICAL.md)
- [Admin / Operations Role Guide](./DEMO_GUIDE_ADMIN.md)
