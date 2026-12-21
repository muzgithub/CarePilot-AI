# CarePilot AI — Patient Role Demo Guide

**Demo Account:** `patient@carepilot.local`  
**Password:** `Password@123`  
**Access Mode:** Read-only in demo mode (create a real patient account via `/register` to submit live forms).

---

## Purpose of the Patient Portal
The Patient Portal guides a patient from feeling unwell all the way through specialist booking, doctor visits, lab uploads, pharmacy orders, payments, and a downloadable care history PDF.

---

## Step-by-Step Walkthrough

### 1. Home & Care Progress (`/app/home`)
- Displays the **Care Progress Bar** (`Booked → Visit → Medicines → Paid`) so the patient always knows what comes next.
- Provides quick-launch cards for symptoms, visits, medicines, payments, lab reports, and care journey.
- Switch the entire interface between **English, Hindi, and Tamil** from the top bar.

### 2. Share Symptoms (`/app/health-interviews/new`)
- Patients describe how they feel by typing or using **Voice Input** (Chrome/Edge).
- Submitting symptoms does **not** diagnose a disease — it routes the patient to the most appropriate clinical department.

### 3. AI Specialist Matching & Booking (`/app/health-interviews`)
- View all submitted symptom forms and their status (`Suggest & book` vs. `Doctor booked`).
- CarePilot suggests a department (using Gemini AI or built-in rules) and shows matching doctors.
- Patients can **Auto-book** the earliest available slot or manually choose a doctor and time.

### 4. Visits, Calendar & Waiting Queue (`/app/appointments`)
- View upcoming and past visits in **List**, **Calendar**, or **Waiting Queue** views.
- Reschedule or cancel scheduled visits, and see doctor revisit alerts and consultation fee status badges.

### 5. Upload Lab Reports (`/app/reports`)
- Upload lab test results (PDF or images).
- Uploading a report automatically notifies the clinic and makes it visible to the assigned doctor.

### 6. Prescriptions & Medicine Orders (`/app/prescriptions`, `/app/pharmacy`)
- Open any prescription to see prescribed medicines, dosages, frequency, and duration.
- Use **Voice Prescription** to listen to instructions aloud, or click **Generate explanation** for plain-language purpose, dosage, and precaution guidance.
- Order prescribed medicines directly from the clinic pharmacy.

### 7. Payments & PDF Invoices (`/app/payments`)
- View all **Doctor Fees** and **Medicine Fees** in one place.
- Pay online via **Razorpay** or settle at the clinic desk.
- Download official **PDF invoices** with English, Hindi, or Tamil labels.

### 8. My Care Journey & Care Report PDF (`/app/journey`)
- Displays a chronological timeline of every symptom intake, visit, lab report, prescription, and payment.
- Click **Download care report PDF** to export a structured summary grouped by symptom episode.

### 9. Reminders, Messages & Analytics (`/app/follow-ups`, `/app/notifications`, `/app/analytics`)
- Track upcoming follow-up reminders, read clinic notifications, and view personal visit/payment summaries.
