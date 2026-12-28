/**
 * Seed demo users + patient/doctor profiles for CarePilot MERN.
 * Run: npm run seed (from server/)
 *
 * Password for all: Password@123
 */
import { connectDb } from '../config/db.js'
import { seedSiteContentFromDefaults } from '../services/siteContentService.js'
import { User } from '../models/User.js'
import { Patient } from '../models/Patient.js'
import { Doctor, defaultWorkingHours } from '../models/Doctor.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { DISCLAIMER } from '../config/constants.js'
import { seedDoctorPhotos } from './doctorPhotos.js'

const DEMO_MEDICINES = [
  { sku: 'MED-0001', name: 'Paracetamol', strength: '500 mg', form: 'Tablet', unit_price: 12.5, stock_qty: 120, reorder_level: 30 },
  { sku: 'MED-0002', name: 'Cetirizine', strength: '10 mg', form: 'Tablet', unit_price: 8, stock_qty: 80, reorder_level: 20 },
  { sku: 'MED-0003', name: 'Amoxicillin', strength: '250 mg', form: 'Capsule', unit_price: 18.75, stock_qty: 45, reorder_level: 25 },
  { sku: 'MED-0004', name: 'Omeprazole', strength: '20 mg', form: 'Capsule', unit_price: 22, stock_qty: 8, reorder_level: 15 },
  { sku: 'MED-0005', name: 'ORS Powder', strength: '21 g', form: 'Sachet', unit_price: 6.5, stock_qty: 200, reorder_level: 40 },
  { sku: 'MED-0006', name: 'Ibuprofen', strength: '400 mg', form: 'Tablet', unit_price: 14, stock_qty: 5, reorder_level: 20 },
]

const DEMO_PASSWORD = 'Password@123'

const DEMO_USERS = [
  { email: 'muzafarahmed840@gmail.com', full_name: 'System Admin', role: 'admin' },
  { email: 'admin@carepilot.local', full_name: 'Demo Admin', role: 'admin' },
  { email: 'patient@carepilot.local', full_name: 'Demo Patient', role: 'patient' },
  { email: 'doctor@carepilot.local', full_name: 'Demo Doctor', role: 'doctor' },
  { email: 'medical@carepilot.local', full_name: 'Demo Medical', role: 'medical' },
  { email: 'pulm@carepilot.local', full_name: 'Dr. Pulmonology', role: 'doctor' },
  { email: 'cardio@carepilot.local', full_name: 'Dr. Cardiology', role: 'doctor' },
  { email: 'ent@carepilot.local', full_name: 'Dr. ENT', role: 'doctor' },
  { email: 'ortho@carepilot.local', full_name: 'Dr. Orthopedics', role: 'doctor' },
]

const DOCTOR_PROFILES = {
  'doctor@carepilot.local': {
    department: 'General Medicine',
    specialization: 'Internal Medicine',
    consultation_fee: 500,
  },
  'pulm@carepilot.local': {
    department: 'Pulmonology',
    specialization: 'Respiratory Medicine',
    consultation_fee: 700,
  },
  'cardio@carepilot.local': {
    department: 'Cardiology',
    specialization: 'Heart Care',
    consultation_fee: 800,
  },
  'ent@carepilot.local': {
    department: 'ENT',
    specialization: 'Ear Nose Throat',
    consultation_fee: 600,
  },
  'ortho@carepilot.local': {
    department: 'Orthopedics',
    specialization: 'Bones & Joints',
    consultation_fee: 650,
  },
}

async function upsertUser(spec, passwordHash) {
  const email = spec.email.toLowerCase()
  let user = await User.findOne({ email }).select('+password_hash')
  if (user) {
    user.full_name = spec.full_name
    user.role = spec.role
    user.password_hash = passwordHash
    user.is_active = true
    user.email_verified = true
    user.email_verified_at = user.email_verified_at || new Date()
    await user.save()
    console.log(`  updated user: ${email} (${spec.role})`)
  } else {
    user = await User.create({
      email,
      full_name: spec.full_name,
      role: spec.role,
      password_hash: passwordHash,
      is_active: true,
      email_verified: true,
      email_verified_at: new Date(),
    })
    console.log(`  created user: ${email} (${spec.role})`)
  }
  return user
}

async function ensurePatientForUser(user) {
  let patient = await Patient.findOne({ user_id: user._id })
  if (patient) {
    console.log(`  patient ok: ${patient.patient_code}`)
    return patient
  }
  const patient_code = await Patient.nextPatientCode()
  patient = await Patient.create({
    patient_code,
    user_id: user._id,
    full_name: user.full_name,
    email: user.email,
    gender: 'unspecified',
    blood_group: 'unknown',
  })
  console.log(`  patient profile: ${patient_code}`)
  return patient
}

async function ensureDoctorForUser(user) {
  const profile = DOCTOR_PROFILES[user.email]
  if (!profile) return null

  let doctor = await Doctor.findOne({ user_id: user._id })
  if (doctor) {
    doctor.full_name = user.full_name
    doctor.email = user.email
    doctor.department = profile.department
    doctor.specialization = profile.specialization
    doctor.consultation_fee = profile.consultation_fee
    doctor.is_active = true
    if (!doctor.working_hours?.length) {
      doctor.working_hours = defaultWorkingHours()
    }
    await doctor.save()
    console.log(`  doctor ok: ${doctor.doctor_code}`)
    return doctor
  }

  const doctor_code = await Doctor.nextDoctorCode()
  doctor = await Doctor.create({
    doctor_code,
    user_id: user._id,
    full_name: user.full_name,
    email: user.email,
    department: profile.department,
    specialization: profile.specialization,
    consultation_fee: profile.consultation_fee,
    working_hours: defaultWorkingHours(),
    is_active: true,
  })
  console.log(`  doctor profile: ${doctor_code} (${profile.department})`)
  return doctor
}

async function seed() {
  await connectDb()
  console.log('[seed] CarePilot demo users + profiles')
  console.log(`[seed] password for all: ${DEMO_PASSWORD}`)

  const passwordHash = await User.hashPassword(DEMO_PASSWORD)

  for (const spec of DEMO_USERS) {
    const user = await upsertUser(spec, passwordHash)
    if (user.role === 'patient') {
      await ensurePatientForUser(user)
    }
    if (user.role === 'doctor') {
      await ensureDoctorForUser(user)
    }
  }

  await seedDoctorPhotos()

  const demoPatient = await Patient.findOne({ email: 'patient@carepilot.local' })
  const patientUser = await User.findOne({ email: 'patient@carepilot.local' })
  if (demoPatient && patientUser) {
    const existing = await HealthInterview.findOne({ patient_id: demoPatient._id })
    if (!existing) {
      const symptoms = 'Persistent dry cough and mild shortness of breath for one week'
      await HealthInterview.create({
        patient_id: demoPatient._id,
        created_by_user_id: patientUser._id,
        symptoms,
        symptom_duration: '1 week',
        allergies: 'None reported',
        medical_history: 'None reported',
        current_medicines: 'None reported',
        diet: 'Mostly home-cooked vegetarian',
        exercise: 'Walks 3 times a week',
        sleep_hours: 6,
        water_intake_liters: 1.5,
        smoking: 'no',
        alcohol: 'occasional',
        stress_level: 'moderate',
        coordinator_summary: `Care coordinator intake summary (not a diagnosis). Symptoms: ${symptoms}. Duration: 1 week. ${DISCLAIMER}`,
        status: 'submitted',
      })
      console.log('  sample interview: cough / pulmonology path')
    } else {
      console.log('  sample interview ok')
    }
  }

  for (const med of DEMO_MEDICINES) {
    const existing = await PharmacyMedicine.findOne({ sku: med.sku })
    if (existing) {
      console.log(`  medicine ok: ${med.sku} ${med.name}`)
      continue
    }
    await PharmacyMedicine.create({ ...med, is_active: true })
    console.log(`  medicine created: ${med.sku} ${med.name}`)
  }

  await seedSiteContentFromDefaults()
  console.log('  site content cms seeded (en/hi/ta if missing)')

  console.log('[seed] done')
  console.log('[seed] demo payments: complete a visit + Give → pending fees on Payments')
  console.log('[seed] Razorpay: set RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET in server/.env for online pay demo')
  process.exit(0)
}

seed().catch((err) => {
  console.error('[seed] failed', err)
  process.exit(1)
})
