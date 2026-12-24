import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { StockRequest } from '../models/StockRequest.js'
import { User } from '../models/User.js'
import { doctorAccessiblePatientIds } from './patientService.js'
import { findPrescription } from './prescriptionService.js'
import { applyPatientIdScope } from '../utils/scopeFilters.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function mapMedicine(row) {
  return row.toPublicJSON()
}

function mapOrder(row, extras = {}) {
  return {
    id: row._id.toString(),
    order_number: row.order_number,
    prescription_id: row.prescription_id ? row.prescription_id.toString() : null,
    patient_id: row.patient_id.toString(),
    created_by_user_id: row.created_by_user_id.toString(),
    status: row.status,
    total_amount: Number(row.total_amount || 0),
    notes: row.notes,
    items: (row.items || []).map((it) => ({
      medicine_id: it.medicine_id.toString(),
      medicine_name: it.medicine_name,
      quantity: Number(it.quantity || 1),
      unit_price: Number(it.unit_price || 0),
      line_total: Number(it.line_total || 0),
    })),
    fulfilled_at: row.fulfilled_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    disclaimer: DISCLAIMER,
    ...extras,
  }
}

function mapStockRequest(row, requester = null, reviewer = null) {
  return {
    id: row._id.toString(),
    request_number: row.request_number,
    request_type: row.request_type,
    status: row.status,
    medicine_id: row.medicine_id ? row.medicine_id.toString() : null,
    medicine_name: row.medicine_name,
    strength: row.strength,
    form: row.form,
    quantity: Number(row.quantity || 0),
    unit_price: row.unit_price != null ? Number(row.unit_price) : null,
    notes: row.notes,
    admin_notes: row.admin_notes,
    requested_by_user_id: row.requested_by_user_id.toString(),
    requested_by_name: requester?.full_name || null,
    requested_by_email: requester?.email || null,
    reviewed_by_user_id: row.reviewed_by_user_id ? row.reviewed_by_user_id.toString() : null,
    reviewed_by_name: reviewer?.full_name || null,
    reviewed_at: row.reviewed_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

async function mapStockRequests(rows) {
  const userIds = [
    ...new Set(
      rows
        .flatMap((row) => [row.requested_by_user_id, row.reviewed_by_user_id])
        .filter(Boolean)
        .map((id) => id.toString()),
    ),
  ]
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select('full_name email').lean()
    : []
  const userMap = new Map(users.map((user) => [user._id.toString(), user]))
  return rows.map((row) =>
    mapStockRequest(
      row,
      userMap.get(row.requested_by_user_id.toString()) || null,
      row.reviewed_by_user_id ? userMap.get(row.reviewed_by_user_id.toString()) || null : null,
    ),
  )
}

async function mapStockRequestDoc(row) {
  const [mapped] = await mapStockRequests([row])
  return mapped
}

async function resolveMedicine(item) {
  if (item.medicine_id && mongoose.isValidObjectId(item.medicine_id)) {
    const byId = await PharmacyMedicine.findOne({ _id: item.medicine_id, is_active: true })
    if (byId) return byId
  }
  const name = String(item.medicine_name || '').trim()
  if (!name) return null
  return PharmacyMedicine.findOne({
    is_active: true,
    name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  })
}

export async function listMedicines(actor, query = {}) {
  if (!['admin', 'navigator', 'medical', 'doctor', 'patient'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  // Patients should not browse full catalog — they use orderable; still allow doctors/staff.
  if (actor.role === 'patient') throw httpError('Forbidden', 403)

  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 20))
  const filter = {}

  if (query.active === '1' || query.active === 1 || query.active === true) filter.is_active = true
  if (query.active === '0' || query.active === 0) filter.is_active = false
  if (query.q) {
    const q = String(query.q).trim()
    filter.$or = [{ name: new RegExp(q, 'i') }, { sku: new RegExp(q, 'i') }, { strength: new RegExp(q, 'i') }]
  }
  if (query.low_stock === '1' || query.low_stock === true) {
    // stock_qty <= reorder_level — evaluated in memory after fetch for simplicity, or $expr
    filter.$expr = { $lte: ['$stock_qty', '$reorder_level'] }
  }

  const [total, rows] = await Promise.all([
    PharmacyMedicine.countDocuments(filter),
    PharmacyMedicine.find(filter)
      .sort({ name: 1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  return {
    items: rows.map(mapMedicine),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    disclaimer: DISCLAIMER,
  }
}

export async function findMedicine(id) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await PharmacyMedicine.findById(id)
  return row ? mapMedicine(row) : null
}

export async function createMedicine(input, actor) {
  if (!['admin', 'navigator'].includes(actor.role)) throw httpError('Forbidden', 403)
  const name = String(input.name || '').trim()
  if (!name) throw httpError('Validation failed', 422, { name: 'Name is required.' })
  const sku = String(input.sku || '').trim() || (await PharmacyMedicine.nextSku())
  if (await PharmacyMedicine.findOne({ sku })) {
    throw httpError('Validation failed', 422, { sku: 'SKU already exists.' })
  }
  const row = await PharmacyMedicine.create({
    sku,
    name,
    strength: String(input.strength || '').trim() || null,
    form: String(input.form || '').trim() || 'Tablet',
    unit_price: Math.max(0, Number(input.unit_price) || 0),
    stock_qty: Math.max(0, Number(input.stock_qty) || 0),
    reorder_level: Math.max(0, Number(input.reorder_level) || 10),
    is_active: input.is_active !== false && input.is_active !== 0 && input.is_active !== '0',
  })
  return mapMedicine(row)
}

export async function updateMedicine(id, input, actor) {
  if (!['admin', 'navigator'].includes(actor.role)) throw httpError('Forbidden', 403)
  if (!mongoose.isValidObjectId(id)) throw httpError('Medicine not found', 404)
  const row = await PharmacyMedicine.findById(id)
  if (!row) throw httpError('Medicine not found', 404)
  if (input.name !== undefined) {
    const name = String(input.name || '').trim()
    if (!name) throw httpError('Validation failed', 422, { name: 'Name is required.' })
    row.name = name
  }
  if (input.strength !== undefined) row.strength = String(input.strength || '').trim() || null
  if (input.form !== undefined) row.form = String(input.form || '').trim() || 'Tablet'
  if (input.unit_price !== undefined) row.unit_price = Math.max(0, Number(input.unit_price) || 0)
  if (input.stock_qty !== undefined) row.stock_qty = Math.max(0, Number(input.stock_qty) || 0)
  if (input.reorder_level !== undefined) row.reorder_level = Math.max(0, Number(input.reorder_level) || 0)
  if (input.is_active !== undefined) {
    row.is_active = input.is_active !== false && input.is_active !== 0 && input.is_active !== '0'
  }
  await row.save()
  return mapMedicine(row)
}

export async function adjustStock(id, input, actor) {
  if (!['admin', 'navigator', 'medical'].includes(actor.role)) throw httpError('Forbidden', 403)
  if (!mongoose.isValidObjectId(id)) throw httpError('Medicine not found', 404)
  const row = await PharmacyMedicine.findById(id)
  if (!row) throw httpError('Medicine not found', 404)

  let delta = Number(input.delta ?? input.quantity ?? input.amount ?? 0)
  if (input.set_qty !== undefined) {
    row.stock_qty = Math.max(0, Number(input.set_qty) || 0)
  } else {
    if (Number.isNaN(delta)) throw httpError('Validation failed', 422, { delta: 'Invalid stock change.' })
    row.stock_qty = Math.max(0, Number(row.stock_qty || 0) + delta)
  }
  await row.save()
  return mapMedicine(row)
}

export async function stockSummary(actor) {
  if (!['admin', 'navigator', 'medical', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const items = await PharmacyMedicine.find({ is_active: true }).sort({ name: 1 })
  const mapped = items.map(mapMedicine)
  const low = mapped.filter((m) => m.is_low_stock)
  return {
    items: mapped,
    low_stock: low,
    totals: {
      medicines: mapped.length,
      low_stock: low.length,
      units: mapped.reduce((s, m) => s + m.stock_qty, 0),
    },
    disclaimer: DISCLAIMER,
  }
}

export async function listOrderableForPatient(actor, prescriptionId = null) {
  if (actor.role !== 'patient') throw httpError('Forbidden', 403)
  const patients = await Patient.find({ user_id: actor._id }).select('_id')
  const ids = patients.map((p) => p._id)
  const filter = { patient_id: { $in: ids }, status: 'issued' }
  if (prescriptionId && mongoose.isValidObjectId(prescriptionId)) filter._id = prescriptionId

  const rows = await Prescription.find(filter).sort({ issued_at: -1, created_at: -1 }).lean()
  const doctorIds = [...new Set(rows.map((rx) => rx.doctor_id?.toString()).filter(Boolean))]
  const [doctors, catalog] = await Promise.all([
    doctorIds.length ? Doctor.find({ _id: { $in: doctorIds } }).select('full_name').lean() : [],
    PharmacyMedicine.find({ is_active: true }).lean(),
  ])
  const doctorMap = new Map(doctors.map((doctor) => [doctor._id.toString(), doctor]))
  const medicineById = new Map(catalog.map((med) => [med._id.toString(), med]))
  const medicineByName = new Map(catalog.map((med) => [String(med.name || '').toLowerCase(), med]))

  function resolveCatalogMedicine(item) {
    if (item.medicine_id && medicineById.has(item.medicine_id.toString())) {
      return medicineById.get(item.medicine_id.toString())
    }
    const name = String(item.medicine_name || '').trim().toLowerCase()
    return name ? medicineByName.get(name) || null : null
  }

  const prescriptions = []

  for (const rx of rows) {
    const doctor = doctorMap.get(rx.doctor_id?.toString()) || null
    const orderable = []
    const unavailable = []
    for (const item of rx.items || []) {
      const med = resolveCatalogMedicine(item)
      const line = {
        medicine_name: item.medicine_name,
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
        instructions: item.instructions,
        quantity: Number(item.quantity || 1),
      }
      if (!med) {
        unavailable.push({
          ...line,
          reason: 'Not in pharmacy inventory — ask staff to stock this medicine.',
        })
        continue
      }
      orderable.push({
        ...line,
        medicine_id: med._id.toString(),
        unit_price: Number(med.unit_price || 0),
        stock_qty: Number(med.stock_qty || 0),
        in_stock: Number(med.stock_qty || 0) > 0,
      })
    }
    prescriptions.push({
      id: rx._id.toString(),
      prescription_number: rx.prescription_number,
      doctor_name: doctor?.full_name || null,
      created_at: rx.created_at,
      notes: rx.notes,
      orderable_items: orderable,
      unavailable_items: unavailable,
    })
  }

  return { prescriptions, disclaimer: DISCLAIMER }
}

export async function createOrder(input, actor) {
  if (!['patient', 'medical', 'admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  const prescriptionId = String(input.prescription_id || '').trim()
  let patientId = String(input.patient_id || '').trim()
  let rx = null

  if (prescriptionId) {
    if (!mongoose.isValidObjectId(prescriptionId)) {
      throw httpError('Validation failed', 422, { prescription_id: 'Invalid prescription.' })
    }
    rx = await Prescription.findById(prescriptionId)
    if (!rx) throw httpError('Prescription not found', 404)
    if (rx.status !== 'issued') throw httpError('Only issued prescriptions can be ordered', 422)
    patientId = rx.patient_id.toString()
  }

  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Patient is required.' })
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (actor.role === 'patient' && String(patient.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }
  if (actor.role === 'patient' && !rx) {
    throw httpError('Patients can only order from issued prescriptions. Use /api/pharmacy/orderable.', 403)
  }

  const selected = Array.isArray(input.items) ? input.items : []
  if (!selected.length) {
    throw httpError('Validation failed', 422, { items: 'Select at least one item.' })
  }

  const orderItems = []
  let total = 0
  for (const sel of selected) {
    let qty = Number(sel.quantity || 1)
    if (Number.isNaN(qty) || qty < 1) continue

    let med = null
    if (sel.medicine_id && mongoose.isValidObjectId(sel.medicine_id)) {
      med = await PharmacyMedicine.findOne({ _id: sel.medicine_id, is_active: true })
    }
    if (!med && sel.medicine_name) {
      med = await resolveMedicine({ medicine_name: sel.medicine_name })
    }
    if (!med) {
      throw httpError('Validation failed', 422, {
        items: `Medicine not found: ${sel.medicine_name || sel.medicine_id}`,
      })
    }

    if (rx) {
      const onRx = (rx.items || []).some((it) => {
        if (it.medicine_id && String(it.medicine_id) === String(med._id)) return true
        return String(it.medicine_name || '').toLowerCase() === String(med.name).toLowerCase()
      })
      if (!onRx) {
        throw httpError('Validation failed', 422, {
          items: `${med.name} is not on this prescription.`,
        })
      }
    }

    const unit = Number(med.unit_price || 0)
    const line = unit * qty
    total += line
    orderItems.push({
      medicine_id: med._id,
      medicine_name: med.name,
      quantity: qty,
      unit_price: unit,
      line_total: line,
    })
  }

  if (!orderItems.length) {
    throw httpError('Validation failed', 422, { items: 'No valid order lines.' })
  }

  const row = await PharmacyOrder.create({
    order_number: await PharmacyOrder.nextNumber(),
    prescription_id: rx?._id || null,
    patient_id: patientId,
    created_by_user_id: actor._id,
    status: 'pending',
    total_amount: total,
    notes: String(input.notes || '').trim() || null,
    items: orderItems,
  })
  try {
    const { ensurePendingForOrder } = await import('./paymentService.js')
    await ensurePendingForOrder(row._id.toString(), actor)
  } catch {
    // payments must not break order create
  }
  return mapOrder(row)
}

export async function listOrders(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 10))
  const filter = {}

  if (actor.role === 'patient') {
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else if (actor.role === 'doctor') {
    const ids = await doctorAccessiblePatientIds(actor._id)
    filter.patient_id = { $in: ids }
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else if (!['admin', 'navigator', 'medical'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  } else {
    await applyPatientIdScope(actor, filter, query.patient_id)
  }

  if (query.status) filter.status = query.status
  if (query.prescription_id && mongoose.isValidObjectId(query.prescription_id)) {
    filter.prescription_id = query.prescription_id
  }

  const [total, rows] = await Promise.all([
    PharmacyOrder.countDocuments(filter),
    PharmacyOrder.find(filter)
      .sort({ created_at: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
  ])
  const patientIds = [...new Set(rows.map((row) => row.patient_id.toString()))]
  const patients = patientIds.length
    ? await Patient.find({ _id: { $in: patientIds } }).select('full_name patient_code').lean()
    : []
  const patientMap = new Map(patients.map((patient) => [patient._id.toString(), patient]))

  return {
    items: rows.map((row) => {
      const patient = patientMap.get(row.patient_id.toString())
      return mapOrder(row, {
        patient_name: patient?.full_name || null,
        patient_code: patient?.patient_code || null,
      })
    }),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    disclaimer: DISCLAIMER,
  }
}

export async function findOrder(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await PharmacyOrder.findById(id)
  if (!row) return null
  if (actor.role === 'patient') {
    const patient = await Patient.findById(row.patient_id)
    if (String(patient?.user_id) !== String(actor._id)) throw httpError('Forbidden', 403)
  } else if (!['admin', 'navigator', 'medical', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  return mapOrder(row)
}

export async function fulfillOrder(id, actor) {
  if (!['medical', 'admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const row = await PharmacyOrder.findById(id)
  if (!row) throw httpError('Order not found', 404)
  if (row.status !== 'pending') throw httpError('Only pending orders can be fulfilled', 400)

  for (const it of row.items || []) {
    const med = await PharmacyMedicine.findById(it.medicine_id)
    if (!med) throw httpError('Medicine missing for order item', 422)
    if (Number(med.stock_qty) < Number(it.quantity)) {
      throw httpError('Insufficient stock', 409, {
        medicine: med.name,
        available: Number(med.stock_qty),
        requested: Number(it.quantity),
      })
    }
  }

  for (const it of row.items || []) {
    await PharmacyMedicine.findByIdAndUpdate(it.medicine_id, {
      $inc: { stock_qty: -Number(it.quantity) },
    })
  }

  row.status = 'fulfilled'
  row.fulfilled_at = new Date()
  await row.save()
  try {
    const { ensurePendingForOrder } = await import('./paymentService.js')
    await ensurePendingForOrder(row._id.toString(), actor)
  } catch {
    // payments must not break fulfill
  }
  return mapOrder(row)
}

export async function cancelOrder(id, actor) {
  if (!['patient', 'medical', 'admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const row = await PharmacyOrder.findById(id)
  if (!row) throw httpError('Order not found', 404)
  if (actor.role === 'patient') {
    const patient = await Patient.findById(row.patient_id)
    if (String(patient?.user_id) !== String(actor._id)) throw httpError('Forbidden', 403)
  }
  if (row.status !== 'pending') throw httpError('Only pending orders can be cancelled', 422)
  row.status = 'cancelled'
  await row.save()
  return mapOrder(row)
}

export async function dispenseFromPrescription(input, actor) {
  if (!['medical', 'admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const prescriptionId = String(input.prescription_id || '').trim()
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw httpError('Validation failed', 422, { prescription_id: 'Prescription is required.' })
  }

  const mapped = await findPrescription(prescriptionId, actor)
  if (!mapped) throw httpError('Prescription not found', 404)
  if (mapped.status !== 'issued') throw httpError('Only issued prescriptions can be dispensed', 400)

  const overrides = {}
  if (Array.isArray(input.items)) {
    for (const line of input.items) {
      const mid = String(line.medicine_id || '')
      const qty = Number(line.quantity || 0)
      if (mongoose.isValidObjectId(mid) && qty > 0) overrides[mid] = qty
    }
  }

  const orderItems = []
  for (const item of mapped.items || []) {
    const med = await resolveMedicine(item)
    if (!med) continue
    const mid = med._id.toString()
    const qty = overrides[mid] ?? Math.max(1, Number(item.quantity || 1))
    orderItems.push({ medicine_id: mid, quantity: qty })
  }
  if (!orderItems.length) {
    throw httpError('No pharmacy-linked medicines on this prescription to dispense', 422)
  }

  const order = await createOrder(
    {
      patient_id: mapped.patient_id,
      prescription_id: prescriptionId,
      notes: String(input.notes || '').trim() || `Dispensed from ${mapped.prescription_number}`,
      items: orderItems,
    },
    actor,
  )
  const fulfilled = await fulfillOrder(order.id, actor)

  return {
    order: fulfilled,
    prescription_id: prescriptionId,
    prescription_number: mapped.prescription_number,
    patient_id: mapped.patient_id,
    patient_name: mapped.patient_name,
    dispensed_items: fulfilled.items || [],
    disclaimer: DISCLAIMER,
  }
}

function summarizeDispenseStatus(lines) {
  const linked = lines.filter((l) => l.medicine_id)
  if (!linked.length) {
    return {
      dispense_status: 'not_given',
      dispense_status_label: 'Not given',
      prescribed_qty: 0,
      given_qty: 0,
    }
  }
  let prescribed = 0
  let given = 0
  for (const l of linked) {
    prescribed += Number(l.prescribed_qty || 0)
    given += Number(l.given_qty || 0)
  }
  let status = 'not_given'
  let label = 'Not given'
  if (given <= 0) {
    status = 'not_given'
    label = 'Not given'
  } else if (given >= prescribed) {
    status = 'given'
    label = 'Prescription given'
  } else {
    status = 'partial'
    label = 'Partially given'
  }
  return {
    dispense_status: status,
    dispense_status_label: label,
    prescribed_qty: prescribed,
    given_qty: given,
  }
}

export async function dispenseStatusBoard(actor, filters = {}) {
  if (!['admin', 'navigator', 'medical', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  const filter = { status: 'issued' }
  if (filters.patient_id && mongoose.isValidObjectId(filters.patient_id)) {
    filter.patient_id = filters.patient_id
  }

  const rows = await Prescription.find(filter).sort({ created_at: -1 }).limit(200).lean()
  const prescriptions = []
  const rxIds = rows.map((rx) => rx._id)
  const patientIds = [...new Set(rows.map((rx) => rx.patient_id?.toString()).filter(Boolean))]
  const doctorIds = [...new Set(rows.map((rx) => rx.doctor_id?.toString()).filter(Boolean))]

  const [patients, doctors, orders, medicines] = await Promise.all([
    patientIds.length ? Patient.find({ _id: { $in: patientIds } }).lean() : [],
    doctorIds.length ? Doctor.find({ _id: { $in: doctorIds } }).lean() : [],
    rxIds.length
      ? PharmacyOrder.find({ prescription_id: { $in: rxIds } }).sort({ created_at: -1 }).lean()
      : [],
    PharmacyMedicine.find({ is_active: true }).lean(),
  ])

  const patientMap = new Map(patients.map((p) => [p._id.toString(), p]))
  const doctorMap = new Map(doctors.map((d) => [d._id.toString(), d]))
  const ordersByRx = new Map()
  for (const order of orders) {
    const key = order.prescription_id?.toString()
    if (!key) continue
    if (!ordersByRx.has(key)) ordersByRx.set(key, [])
    ordersByRx.get(key).push(order)
  }
  const medicineById = new Map(medicines.map((m) => [m._id.toString(), m]))
  const medicineByName = new Map(
    medicines.map((m) => [String(m.name || '').trim().toLowerCase(), m]),
  )

  function resolveMedicineCached(item) {
    if (item.medicine_id) {
      const byId = medicineById.get(item.medicine_id.toString())
      if (byId) return byId
    }
    const name = String(item.medicine_name || '').trim().toLowerCase()
    return name ? medicineByName.get(name) || null : null
  }

  for (const rx of rows) {
    const patient = patientMap.get(rx.patient_id?.toString()) || null
    const doctor = doctorMap.get(rx.doctor_id?.toString()) || null
    const allOrders = ordersByRx.get(rx._id.toString()) || []
    const fulfilledOrders = allOrders.filter((o) => o.status === 'fulfilled')
    const givenByMed = {}
    for (const o of fulfilledOrders) {
      for (const it of o.items || []) {
        const key = it.medicine_id.toString()
        givenByMed[key] = (givenByMed[key] || 0) + Number(it.quantity || 0)
      }
    }

    const lines = (rx.items || []).map((item) => {
      const med = resolveMedicineCached(item)
      const mid = med?._id?.toString() || null
      return {
        medicine_id: mid,
        medicine_name: item.medicine_name,
        prescribed_qty: Number(item.quantity || 1),
        given_qty: mid ? Number(givenByMed[mid] || 0) : 0,
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
      }
    })
    const summary = summarizeDispenseStatus(lines)
    const lastGiven = fulfilledOrders
      .map((o) => o.fulfilled_at)
      .filter(Boolean)
      .sort((a, b) => new Date(b) - new Date(a))[0]

    const entry = {
      prescription_id: rx._id.toString(),
      id: rx._id.toString(),
      prescription_number: rx.prescription_number,
      patient_id: rx.patient_id.toString(),
      patient_name: patient?.full_name || null,
      patient_code: patient?.patient_code || null,
      doctor_name: doctor?.full_name || null,
      created_at: rx.created_at,
      updated_at: rx.updated_at,
      items: lines,
      ...summary,
      last_given_at: lastGiven || null,
      orders: allOrders.map((o) => ({
        id: o._id.toString(),
        order_number: o.order_number,
        status: o.status,
        total_amount: Number(o.total_amount || 0),
        fulfilled_at: o.fulfilled_at,
        created_at: o.created_at,
      })),
    }

    if (filters.dispense_status && filters.dispense_status !== entry.dispense_status) continue
    prescriptions.push(entry)
  }

  const byPatientMap = new Map()
  for (const rx of prescriptions) {
    const key = rx.patient_id
    if (!byPatientMap.has(key)) {
      byPatientMap.set(key, {
        patient_id: rx.patient_id,
        patient_name: rx.patient_name,
        patient_code: rx.patient_code,
        prescription_count: 0,
        given_count: 0,
        partial_count: 0,
        not_given_count: 0,
        prescriptions: [],
      })
    }
    const group = byPatientMap.get(key)
    group.prescription_count += 1
    if (rx.dispense_status === 'given') group.given_count += 1
    else if (rx.dispense_status === 'partial') group.partial_count += 1
    else group.not_given_count += 1
    group.prescriptions.push(rx)
  }

  const by_patient = Array.from(byPatientMap.values())
  const counts = {
    prescription_total: prescriptions.length,
    given: 0,
    partial: 0,
    not_given: 0,
    patient_total: by_patient.length,
  }
  for (const rx of prescriptions) {
    counts[rx.dispense_status] = (counts[rx.dispense_status] || 0) + 1
  }

  return {
    counts,
    by_prescription: prescriptions,
    by_patient,
    disclaimer: DISCLAIMER,
  }
}

export async function listStockRequests(actor, query = {}) {
  if (!['admin', 'navigator', 'medical'].includes(actor.role)) throw httpError('Forbidden', 403)
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 20))
  const filter = {}
  if (actor.role === 'medical') filter.requested_by_user_id = actor._id
  if (query.status) filter.status = query.status

  const [total, pending_count, rows] = await Promise.all([
    StockRequest.countDocuments(filter),
    StockRequest.countDocuments({ status: 'pending' }),
    StockRequest.find(filter)
      .sort({ status: 1, created_at: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  return {
    items: await mapStockRequests(rows),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    pending_count,
    disclaimer: DISCLAIMER,
  }
}

export async function createStockRequest(input, actor) {
  if (!['medical', 'admin', 'navigator'].includes(actor.role)) throw httpError('Forbidden', 403)

  let medicineId =
    input.medicine_id && mongoose.isValidObjectId(input.medicine_id) ? input.medicine_id : null
  let medicineName = String(input.medicine_name || '').trim()
  let strength = String(input.strength || '').trim() || null
  let form = String(input.form || '').trim() || null
  const quantity = Number(input.quantity || input.quantity_requested || 0)
  let unitPrice =
    input.unit_price != null && input.unit_price !== ''
      ? Math.max(0, Number(input.unit_price) || 0)
      : null
  const notes = String(input.notes || input.reason || '').trim() || null

  const errors = {}
  if (Number.isNaN(quantity) || quantity < 1 || quantity > 99999) {
    errors.quantity = 'Quantity must be between 1 and 99999.'
  }

  let requestType = 'new_medicine'
  if (medicineId) {
    const med = await PharmacyMedicine.findById(medicineId)
    if (!med || !med.is_active) {
      errors.medicine_id = 'Medicine not found in stock.'
    } else {
      requestType = 'restock'
      medicineName = med.name
      strength = med.strength
      form = med.form
      if (unitPrice == null) unitPrice = Number(med.unit_price || 0)
    }
  } else if (!medicineName) {
    errors.medicine_name = 'Medicine name is required for a new stock request.'
  } else {
    form = form || 'Tablet'
  }

  if (Object.keys(errors).length) throw httpError('Validation failed', 422, errors)

  const row = await StockRequest.create({
    request_number: await StockRequest.nextNumber(),
    request_type: requestType,
    medicine_id: medicineId,
    medicine_name: medicineName,
    strength,
    form,
    quantity,
    unit_price: unitPrice,
    notes,
    requested_by_user_id: actor._id,
    status: 'pending',
  })
  const mapped = await mapStockRequestDoc(row)
  try {
    const { notifyAdmins } = await import('./notificationService.js')
    const title =
      row.request_type === 'restock' ? 'Stock restock requested' : 'New medicine stock requested'
    await notifyAdmins(
      title,
      `${actor.full_name || 'Medical staff'} requested ${row.medicine_name} × ${row.quantity} (${row.request_number}). Open Pharmacy → Stock requests to buy and add.`,
      'urgent',
    )
  } catch {
    // never break stock request
  }
  return mapped
}

export async function approveStockRequest(id, input, actor) {
  if (!['admin', 'navigator'].includes(actor.role)) throw httpError('Forbidden', 403)
  if (!mongoose.isValidObjectId(id)) throw httpError('Stock request not found', 404)
  const row = await StockRequest.findById(id)
  if (!row) throw httpError('Stock request not found', 404)
  if (row.status !== 'pending') throw httpError('Only pending requests can be approved', 400)

  row.admin_notes = String(input.admin_notes || '').trim() || null
  row.status = 'approved'
  row.reviewed_by_user_id = actor._id
  row.reviewed_at = new Date()

  let medicine = row.medicine_id ? await PharmacyMedicine.findById(row.medicine_id) : null
  if (!medicine) {
    medicine = await PharmacyMedicine.findOne({
      name: new RegExp(`^${row.medicine_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    })
  }

  const qty =
    input.quantity != null && input.quantity !== ''
      ? Math.max(1, Number(input.quantity) || row.quantity)
      : row.quantity
  const price =
    input.unit_price != null && input.unit_price !== ''
      ? Math.max(0, Number(input.unit_price) || 0)
      : row.unit_price != null
        ? Number(row.unit_price)
        : 0

  if (!medicine) {
    medicine = await PharmacyMedicine.create({
      sku: await PharmacyMedicine.nextSku(),
      name: row.medicine_name,
      strength: row.strength,
      form: row.form || 'Tablet',
      unit_price: price,
      stock_qty: qty,
      reorder_level: 10,
      is_active: true,
    })
  } else {
    medicine.stock_qty = Number(medicine.stock_qty || 0) + qty
    if (price >= 0) medicine.unit_price = price
    if (row.strength) medicine.strength = row.strength
    if (row.form) medicine.form = row.form
    await medicine.save()
  }

  row.medicine_id = medicine._id
  await row.save()
  try {
    const { deliverToUser } = await import('./notificationService.js')
    await deliverToUser({
      user_id: row.requested_by_user_id,
      channel: 'in_app',
      title: 'Stock request approved',
      body: `${row.medicine_name} × ${qty} was added to inventory (${row.request_number}).`,
      priority: 'normal',
    })
  } catch {
    // never break approve
  }
  return {
    request: await mapStockRequestDoc(row),
    medicine: mapMedicine(medicine),
    disclaimer: DISCLAIMER,
  }
}

export async function rejectStockRequest(id, input, actor) {
  if (!['admin', 'navigator'].includes(actor.role)) throw httpError('Forbidden', 403)
  if (!mongoose.isValidObjectId(id)) throw httpError('Stock request not found', 404)
  const row = await StockRequest.findById(id)
  if (!row) throw httpError('Stock request not found', 404)
  if (row.status !== 'pending') throw httpError('Only pending requests can be rejected', 400)
  row.status = 'rejected'
  row.reviewed_by_user_id = actor._id
  row.reviewed_at = new Date()
  row.admin_notes = String(input.admin_notes || input.notes || '').trim() || null
  await row.save()
  try {
    const { deliverToUser } = await import('./notificationService.js')
    await deliverToUser({
      user_id: row.requested_by_user_id,
      channel: 'in_app',
      title: 'Stock request rejected',
      body: `${row.medicine_name} request ${row.request_number} was rejected.${row.admin_notes ? ` Note: ${row.admin_notes}` : ''}`,
      priority: 'normal',
    })
  } catch {
    // never break reject
  }
  return mapStockRequestDoc(row)
}

export async function cancelStockRequest(id, actor) {
  if (!['admin', 'navigator', 'medical'].includes(actor.role)) throw httpError('Forbidden', 403)
  if (!mongoose.isValidObjectId(id)) throw httpError('Stock request not found', 404)
  const row = await StockRequest.findById(id)
  if (!row) throw httpError('Stock request not found', 404)
  if (actor.role === 'medical' && String(row.requested_by_user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }
  if (row.status !== 'pending') throw httpError('Only pending requests can be cancelled', 400)
  row.status = 'cancelled'
  await row.save()
  return mapStockRequestDoc(row)
}
