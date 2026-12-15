import mongoose from 'mongoose';
import { level } from './academicFields.js';
const schema = new mongoose.Schema({
  departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
  contactType: { type: String, required: true,
    enum: ['Head of Department', 'Examination Officer', 'Level Adviser', 'Department Office'] },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  level: { ...level, required() { return this.contactType === 'Level Adviser'; } },
  officialPhone: { type: String, required: true, match: /^\+[1-9]\d{7,14}$/ },
  officeLocation: { type: String, required: true, trim: true, maxlength: 200 },
  officeHours: { type: String, trim: true, maxlength: 200 },
  isActive: { type: Boolean, default: true },
  status: { type: String, enum: ['draft', 'approved', 'unpublished'], default: 'draft' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
}, { timestamps: true, optimisticConcurrency: true });
schema.pre('validate', function () {
  if (this.contactType !== 'Level Adviser' && this.level) this.invalidate('level', 'Level is only valid for Level Advisers.');
});
schema.index({ departmentId: 1, contactType: 1, level: 1, status: 1, isActive: 1 });
schema.index({ departmentId: 1, contactType: 1, level: 1 }, { unique: true,
  partialFilterExpression: { status: 'approved', isActive: true } });
// Future student-facing callers must use this explicit projection/filter.
schema.statics.findPublic = function (departmentId) {
  if (!mongoose.isObjectIdOrHexString(departmentId)) throw new Error('A valid department ID is required.');
  return this.find({ departmentId, isActive: true, status: 'approved' })
    .select('contactType name level officialPhone officeLocation officeHours');
};
export default mongoose.model('DepartmentContact', schema);
