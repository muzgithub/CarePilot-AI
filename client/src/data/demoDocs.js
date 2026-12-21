export const DEMO_DOCS = [
  {
    id: 'all',
    shortLabel: 'Complete Guide (All Roles)',
    title: 'Complete Application Demo Guide',
    badge: 'All Roles',
    accent: '#0d9488',
    account: null,
    summary:
      'End-to-end walkthrough of CarePilot AI covering the public hospital website, Patient, Doctor, Medical/Pharmacy, and Admin portals. Demo accounts (*@carepilot.local) are read-only so anyone can explore safely.',
    flow: [
      'Public Website',
      'Patient Symptoms',
      'AI Specialist Match',
      'Book Visit',
      'Doctor Desk',
      'Prescription (Digital/OCR)',
      'Pharmacy Dispense',
      'Online / Desk Pay',
      'Care Report PDF',
      'Admin Today Board',
    ],
    sections: [
      {
        heading: '1. Public Hospital Website (/, /about, /services, /doctors, /book, /contact)',
        points: [
          'Visitors can explore clinical departments, browse specialist doctors, book a Guest Visit without signing up, or send a contact enquiry.',
          'Supports Light / Dark mode and English, Hindi, and Tamil languages across the entire app.',
          'Click ▶ Demo in the header at any time to launch the interactive guided walkthrough.',
        ],
      },
      {
        heading: '2. Patient Portal (patient@carepilot.local)',
        points: [
          'Home (/app/home) shows the Care Progress Bar (Booked → Visit → Medicines → Paid) and quick action cards.',
          'Share symptoms by typing or speaking (/app/health-interviews/new); CarePilot recommends the right specialist department (guidance only, not a diagnosis).',
          'Track visits in List, Calendar, or Waiting Queue views (/app/appointments), upload lab reports (/app/reports), order medicines (/app/pharmacy), pay bills (/app/payments), and download a Care Report PDF (/app/journey).',
        ],
      },
      {
        heading: '3. Doctor Portal (doctor@carepilot.local / pulm@carepilot.local)',
        points: [
          'Doctor Desk (/app/doctor-dashboard) displays assigned patients, latest symptom intake, AI briefing, and lab reports.',
          'Refer patients to another specialist directly from the desk and optionally book their slot.',
          'Complete visits (/app/appointments) and issue digital prescriptions from pharmacy stock or upload a handwritten prescription scan for OCR extraction (/app/prescriptions/new).',
        ],
      },
      {
        heading: '4. Medical / Pharmacy Portal (medical@carepilot.local)',
        points: [
          'Pharmacy Desk (/app/pharmacy) lists doctor-issued prescriptions ready to dispense and tracks inventory + low-stock alerts.',
          'Dispensing a prescription automatically deducts stock and creates the Medicine Fee bill.',
          'Collect desk payments (Cash / UPI / Card) and print/download PDF invoices (/app/payments).',
        ],
      },
      {
        heading: '5. Admin / Operations Portal (admin@carepilot.local)',
        points: [
          'Today Board (/app/home) summarizes pending fees, low pharmacy stock, unread alerts, and today’s waiting queue.',
          'Manage patients, onboard doctors, and track website Guest Bookings (/app/guest-bookings) and Contact Enquiries (/app/contact-enquiries).',
          'Monitor clinic revenue and trends in Analytics (/app/analytics), benchmark AI routing in AI Scoreboard (/app/ai-lab), and check live health in System Status (/app/integration).',
        ],
      },
    ],
  },
  {
    id: 'patient',
    shortLabel: 'Patient Guide',
    title: 'Patient Role Demo Guide',
    badge: 'Patient',
    accent: '#0d9488',
    account: { email: 'patient@carepilot.local', password: 'Password@123' },
    summary:
      'Guides patients from sharing symptoms and booking the right specialist through visits, lab uploads, pharmacy orders, payments, and downloading a complete Care Report PDF.',
    flow: ['Home', 'Share Symptoms', 'AI Suggest & Book', 'Visits', 'Lab Reports', 'Medicines', 'Payments', 'Care PDF'],
    sections: [
      {
        heading: 'Home & Care Progress (/app/home)',
        points: [
          'Tracks the current stage of care (Booked → Visit → Medicines → Paid) with quick cards for every patient action.',
          'Switch languages between English, Hindi, and Tamil from the top bar.',
        ],
      },
      {
        heading: 'Symptoms & AI Specialist Booking (/app/health-interviews)',
        points: [
          'Type or speak symptoms on /app/health-interviews/new; CarePilot suggests the matching department without diagnosing a disease.',
          'Auto-book the earliest slot or choose a preferred doctor and time manually.',
        ],
      },
      {
        heading: 'Visits & Lab Reports (/app/appointments, /app/reports)',
        points: [
          'View visits in List, Calendar, or Waiting Queue modes, and reschedule or cancel upcoming visits.',
          'Upload lab PDFs/images on /app/reports — the clinic and assigned doctor are notified automatically.',
        ],
      },
      {
        heading: 'Prescriptions, Pharmacy & Payments (/app/prescriptions, /app/pharmacy, /app/payments)',
        points: [
          'Read prescriptions, listen with Voice Prescription playback, and generate plain-language AI medicine explanations.',
          'Order prescribed medicines, pay Doctor and Medicine fees online (Razorpay) or at the desk, and download PDF invoices.',
        ],
      },
      {
        heading: 'My Care Journey PDF (/app/journey)',
        points: [
          'View a full timeline of symptoms, visits, labs, prescriptions, and payments, and export a symptom-grouped Care Report PDF.',
        ],
      },
    ],
  },
  {
    id: 'doctor',
    shortLabel: 'Doctor Guide',
    title: 'Doctor Role Demo Guide',
    badge: 'Doctor',
    accent: '#2563eb',
    account: { email: 'doctor@carepilot.local (or pulm@carepilot.local)', password: 'Password@123' },
    summary:
      'Focused clinical workspace for reviewing patient symptoms, managing appointments, referring to specialists, issuing digital or OCR-scanned prescriptions, and reviewing lab reports.',
    flow: ['Doctor Desk', 'Patient Briefing', 'Visits & Queue', 'Refer Specialist', 'Issue Rx / OCR Scan', 'Lab Reports'],
    sections: [
      {
        heading: 'Doctor Desk & Referrals (/app/doctor-dashboard)',
        points: [
          'Select any assigned patient to inspect their latest symptom intake, AI briefing, and lab reports.',
          'Use Suggest another doctor to refer a patient to another specialist and optionally book their slot.',
        ],
      },
      {
        heading: 'Visits & Attendance (/app/appointments)',
        points: [
          'Manage List, Calendar, and Waiting Queue views for any date.',
          'Mark Patient attended (with discussion notes and revisit date) or Not attended; completing a visit creates the Doctor Fee and links directly to Issue Rx.',
        ],
      },
      {
        heading: 'Digital & Scanned Prescriptions (/app/prescriptions/new)',
        points: [
          'Add medicines directly from live pharmacy inventory with dosage, quantity, frequency, and duration.',
          'Or upload a photo/PDF/DOC of a handwritten prescription — OCR extracts medicines into a draft for review before issuing.',
        ],
      },
      {
        heading: 'Lab Reports, Payments & AI Scoreboard (/app/reports, /app/payments, /app/ai-lab)',
        points: [
          'Review patient lab reports (prior doctors’ labs unlock automatically when a patient is referred).',
          'Track consultation fees and review AI routing metrics in AI Scoreboard and Analytics.',
        ],
      },
    ],
  },
  {
    id: 'medical',
    shortLabel: 'Medical / Pharmacy Guide',
    title: 'Medical / Pharmacy Role Demo Guide',
    badge: 'Medical',
    accent: '#c2410c',
    account: { email: 'medical@carepilot.local', password: 'Password@123' },
    summary:
      'Built for pharmacy staff to dispense doctor-issued prescriptions, monitor medicine stock and reorder levels, and collect medicine fees at the desk.',
    flow: ['Pharmacy Desk', 'Dispense Rx', 'Stock & Low-Stock Alerts', 'Medicine Fees', 'PDF Invoices'],
    sections: [
      {
        heading: 'Pharmacy Desk & Inventory (/app/pharmacy)',
        points: [
          'View doctor-issued prescriptions ready to dispense; giving medicines automatically updates stock and creates a Medicine Fee bill.',
          'Track SKU, strength, unit price, stock quantity, and low-stock reorder alerts.',
        ],
      },
      {
        heading: 'Prescriptions (/app/prescriptions)',
        points: [
          'Inspect issued prescriptions with patient details, prescribing doctor, dosages, quantities, and instructions.',
        ],
      },
      {
        heading: 'Medicine Fee Collection (/app/payments)',
        points: [
          'Collect payments at the pharmacy counter (Cash, UPI, Card), mark bills as received, and download/print PDF invoices.',
        ],
      },
      {
        heading: 'Patient & Intake Context (/app/patients, /app/health-interviews)',
        points: [
          'Look up patient details and view symptom intake forms (read-only) for dispensing context.',
        ],
      },
    ],
  },
  {
    id: 'admin',
    shortLabel: 'Admin Guide',
    title: 'Admin / Operations Role Demo Guide',
    badge: 'Admin',
    accent: '#7c3aed',
    account: { email: 'admin@carepilot.local', password: 'Password@123' },
    summary:
      'Complete hospital operations dashboard covering Today Board metrics, patient & doctor management, website leads, billing & reminders, analytics, and system health.',
    flow: ['Today Board', 'Patients & Doctors', 'Guest Bookings', 'Enquiries', 'Payments & Links', 'Analytics', 'System Status'],
    sections: [
      {
        heading: 'Today Board (/app/home)',
        points: [
          'Live operational snapshot: pending fees, low pharmacy stock, unread alerts, and today’s waiting queue.',
          'One-click quick cards to open Patients, Visits, Payments, Add a Doctor, Reports, Pharmacy, and Analytics.',
        ],
      },
      {
        heading: 'Patients, Doctors & Visits (/app/patients, /app/doctors, /app/appointments)',
        points: [
          'Manage patient records and onboard specialist doctors with department, consultation fee, working hours, and login credentials.',
          'Oversee all clinic appointments across every doctor.',
        ],
      },
      {
        heading: 'Website Leads (/app/guest-bookings, /app/contact-enquiries)',
        points: [
          'Review guest appointment bookings submitted from /book and contact messages submitted from /contact.',
        ],
      },
      {
        heading: 'Billing, Analytics & System Status (/app/payments, /app/analytics, /app/integration)',
        points: [
          'Send payment reminders, copy Guest Pay Links, and audit desk collections.',
          'Monitor clinic revenue and department load in Analytics, benchmark routing in AI Scoreboard, and verify live DB/LLM health in System Status.',
        ],
      },
    ],
  },
]

export function getDemoDoc(id) {
  return DEMO_DOCS.find((d) => d.id === id) || DEMO_DOCS[0]
}
