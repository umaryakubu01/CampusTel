import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const adminSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: {
    type: String, required: true, lowercase: true, trim: true, unique: true,
    maxlength: 254, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  password: {
    type: String, required: true, select: false,
    validate: {
      validator: value => typeof value === 'string'
        && value.trim().length > 0 && value.length >= 12 && Buffer.byteLength(value, 'utf8') <= 72,
      message: 'Password must be at least 12 characters and at most 72 UTF-8 bytes.',
    },
  },
  role: { type: String, enum: ['admin'], default: 'admin' },
  isActive: { type: Boolean, default: true },
  lastLogin: Date,
}, {
  timestamps: true,
  toJSON: { transform: (_doc, result) => { delete result.password; return result; } },
});

adminSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});

adminSchema.methods.comparePassword = async function (candidatePassword) {
  if (typeof candidatePassword !== 'string'
    || Buffer.byteLength(candidatePassword, 'utf8') > 72 || !this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

export default mongoose.model('Admin', adminSchema);
