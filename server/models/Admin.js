import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Department from './Department.js';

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
  role: { type: String, enum: ['admin', 'super_admin', 'department_admin', 'security_admin', 'medical_admin', 'support_admin'], default: 'admin' },
  departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
  isActive: { type: Boolean, default: true },
  archivedAt: { type: Date, default: null },
  mustChangePassword: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0, min: 0 },
  lastLogin: Date,
}, {
  timestamps: true,
  toJSON: { transform: (_doc, result) => { delete result.password; return result; } },
});

adminSchema.index({ role: 1, isActive: 1 });
adminSchema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: 'super_admin' } });

adminSchema.pre('validate', async function () {
  if (this.role === 'department_admin') {
    // Preserve historical assignments when disabling an account after its department closes.
    if (!this.isActive && !this.isNew && !this.isModified('departmentId') && !this.isModified('role')) return;
    if (!this.departmentId || !await Department.exists({ _id: this.departmentId, isActive: true }).session(this.$session())) {
      this.invalidate('departmentId', 'Department administrators require a valid active department.');
    }
  } else if (this.departmentId) {
    this.invalidate('departmentId', 'Only department administrators may have a department.');
  }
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
