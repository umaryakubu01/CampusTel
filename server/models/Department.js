import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 150 },
  code: { type: String, required: true, trim: true, uppercase: true, unique: true,
    match: /^[A-Z][A-Z0-9-]{1,19}$/ },
  faculty: { type: String, trim: true, maxlength: 150 },
  description: { type: String, trim: true, maxlength: 1000 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
schema.index({ isActive: 1, name: 1 });
export default mongoose.model('Department', schema);
