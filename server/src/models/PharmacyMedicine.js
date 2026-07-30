import mongoose from 'mongoose'

const pharmacyMedicineSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, index: true },
    strength: { type: String, default: null },
    form: { type: String, default: 'Tablet' },
    unit_price: { type: Number, default: 0, min: 0 },
    stock_qty: { type: Number, default: 0, min: 0 },
    reorder_level: { type: Number, default: 10, min: 0 },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

pharmacyMedicineSchema.statics.nextSku = async function nextSku() {
  const count = await this.countDocuments()
  return `MED-${String(count + 1).padStart(4, '0')}`
}

pharmacyMedicineSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    sku: this.sku,
    name: this.name,
    strength: this.strength,
    form: this.form,
    unit_price: Number(this.unit_price || 0),
    stock_qty: Number(this.stock_qty || 0),
    reorder_level: Number(this.reorder_level || 0),
    is_low_stock: Number(this.stock_qty || 0) <= Number(this.reorder_level || 0),
    is_active: Boolean(this.is_active),
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
}

export const PharmacyMedicine = mongoose.model('PharmacyMedicine', pharmacyMedicineSchema)
