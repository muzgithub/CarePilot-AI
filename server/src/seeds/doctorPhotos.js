import { readFile } from 'node:fs/promises'
import { Doctor } from '../models/Doctor.js'
import { saveDoctorPhoto } from '../services/doctorService.js'

const DEMO_PHOTOS = {
  'cardio@carepilot.local': 'cardio.jpg',
  'ent@carepilot.local': 'ent.jpg',
  'doctor@carepilot.local': 'doctor.jpg',
  'ortho@carepilot.local': 'ortho.jpg',
  'pulm@carepilot.local': 'pulm.jpg',
}

/** Gives each demo doctor a stock portrait once; later uploads or removals are kept. */
export async function seedDoctorPhotos() {
  const doctors = await Doctor.find({
    email: { $in: Object.keys(DEMO_PHOTOS) },
    demo_photo_seeded: { $ne: true },
  })
  for (const doctor of doctors) {
    if (!doctor.photo_updated_at) {
      const data = await readFile(new URL(`./doctor-photos/${DEMO_PHOTOS[doctor.email]}`, import.meta.url))
      await saveDoctorPhoto(doctor._id, `data:image/jpeg;base64,${data.toString('base64')}`, { role: 'admin' })
      console.log(`  doctor photo: ${doctor.doctor_code}`)
    }
    await Doctor.updateOne({ _id: doctor._id }, { demo_photo_seeded: true }, { timestamps: false })
  }
}
