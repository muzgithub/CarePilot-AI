# CarePilot AI — Admin / Operations Role Demo Guide

**Demo Account:** `admin@carepilot.local`  
**Password:** `Password@123`  
**Access Mode:** Read-only in demo mode (real admin accounts have full CRUD access).

---

## Purpose of the Admin Portal
The Admin Portal provides hospital and clinic administrators with complete visibility over daily operations, staff onboarding, patient records, website leads, billing, AI performance, and system health.

---

## Step-by-Step Walkthrough

### 1. Today Board (`/app/home`)
- Real-time operational dashboard showing **pending fees**, **low pharmacy stock**, **unread notifications**, and **today's waiting queue**.
- One-click quick cards to jump into Patients, Visits, Payments, Add a Doctor, Reports, Pharmacy, and Analytics.

### 2. Patients & Doctors Management (`/app/patients`, `/app/doctors`)
- View, search, add, or update patient profiles and export Care Report PDFs.
- Onboard new specialist doctors (`/app/doctors/new`) with department, specialization, consultation fee, working hours, and login credentials.

### 3. Appointments & Waiting Queue (`/app/appointments`)
- Oversee all clinic visits across every doctor in **List**, **Calendar**, and **Waiting Queue** views.
- Book, reschedule, cancel, or complete visits on behalf of patients and doctors.

### 4. Website Leads (`/app/guest-bookings`, `/app/contact-enquiries`)
- **Guest Bookings**: Review and manage appointment requests submitted from the public `/book` page.
- **Contact Enquiries**: View and respond to messages submitted from the public `/contact` page.

### 5. Payments, Reminders & Guest Pay Links (`/app/payments`, `/app/follow-ups`)
- Monitor all **Doctor Fees** and **Medicine Fees** across the clinic.
- Send email payment reminders, copy **Guest Pay Links** (so patients can pay without logging in), or mark desk payments as received.

### 6. Pharmacy, Prescriptions & Lab Reports (`/app/pharmacy`, `/app/prescriptions`, `/app/reports`)
- Full oversight of pharmacy inventory, issued prescriptions, and uploaded lab reports.

### 7. Analytics, AI Scoreboard & System Status (`/app/analytics`, `/app/ai-lab`, `/app/integration`)
- **Analytics**: Interactive charts tracking appointments, revenue, and operational trends.
- **AI Scoreboard**: Benchmark Gemini AI vs. rule-based symptom routing.
- **System Status**: Verify live API health, MongoDB connectivity, registered REST endpoints, and run a live Gemini/Groq LLM smoke test.
