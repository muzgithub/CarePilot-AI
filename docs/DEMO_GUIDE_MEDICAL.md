# CarePilot AI — Medical / Pharmacy Role Demo Guide

**Demo Account:** `medical@carepilot.local`  
**Password:** `Password@123`  
**Access Mode:** Read-only in demo mode.

---

## Purpose of the Medical / Pharmacy Portal
The Medical Portal is built for clinic pharmacists and dispensary staff to fulfill doctor-issued prescriptions, manage medicine inventory and low-stock alerts, and collect medicine fees at the pharmacy counter.

---

## Step-by-Step Walkthrough

### 1. Pharmacy Desk (`/app/pharmacy`)
- **Dispense Queue (Give Medicines)**: View doctor-issued prescriptions ready to be dispensed. Dispensing automatically deducts stock and generates a **Medicine Fee** bill for the patient.
- **Medicine Inventory**: Browse all medicines with SKU, strength, form, unit price, current stock quantity, and reorder level.
- **Low-Stock Alerts**: Quickly spot medicines below their reorder threshold so stock can be replenished before running out.

### 2. Prescriptions (`/app/prescriptions`)
- Review issued prescriptions with patient details, prescribing doctor, and medicine line counts.
- Open any prescription to inspect exact dosages, quantities, and instructions.

### 3. Payments & Desk Collection (`/app/payments`)
- View pending and paid **Medicine Fees**.
- Collect payments at the pharmacy counter (Cash, UPI, or Card), mark them as received, and download/print **PDF invoices**.

### 4. Patients & Symptoms (`/app/patients`, `/app/health-interviews`)
- Look up patient details and view symptom intake forms (read-only) for dispensing context.

### 5. Home, Messages & Reminders (`/app/home`, `/app/notifications`, `/app/follow-ups`)
- Check the Pharmacy Today Board summary, read clinic alerts, and review follow-up reminders.
