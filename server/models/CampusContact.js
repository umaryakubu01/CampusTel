import mongoose from 'mongoose';

export const contactCategories = {
  security: ['Campus Security', 'Medical Emergency', 'Other Emergency Contacts'],
  medical: ['Medical Emergency', 'School Clinic', 'Accident Response'],
  support: ['Student Affairs', 'Registration Support', 'School Portal Support', 'Payment Support', 'Hostel Support', 'General Student Support'],
};
const schema = new mongoose.Schema({
  domain: { type: String, required: true, enum: ['security', 'medical', 'support'], immutable: true },
  category: { type: String, required: true, enum: [...new Set(Object.values(contactCategories).flat())] },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  officialPhone: { type: String, required: true, trim: true, match: /^\+[1-9]\d{7,14}$/ },
  location: { type: String, required: true, trim: true, maxlength: 200 },
  hours: { type: String, trim: true, maxlength: 200, default: '' },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  isActive: { type: Boolean, default: true },
  status: { type: String, enum: ['draft', 'published', 'unpublished'], default: 'draft' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
}, { timestamps: true, optimisticConcurrency: true });
schema.pre('validate', function () {
  if (this.domain && this.category && !contactCategories[this.domain]?.includes(this.category))
    this.invalidate('category', 'Choose a category for this contact type.');
});
schema.index({ domain: 1, category: 1, status: 1, isActive: 1 });
schema.index({ domain: 1, category: 1 }, { unique: true,
  partialFilterExpression: { status: 'published', isActive: true } });
export default mongoose.model('CampusContact', schema);
