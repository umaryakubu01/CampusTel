import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, required: true, enum: ['academic', 'exam', 'registration', 'event', 'general', 'department', 'security', 'medical', 'support'] },
  message: { type: String, required: true, trim: true, maxlength: 1000 },
  isActive: { type: Boolean, default: true },
  scope: { type: String, enum: ['general', 'department', 'security', 'medical', 'support'] },
  departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
  publicationStatus: { type: String, enum: ['draft', 'published', 'unpublished'] },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
}, { timestamps: true });
announcementSchema.index({ scope: 1, departmentId: 1, publicationStatus: 1, isActive: 1 });

export default mongoose.model('Announcement', announcementSchema);
