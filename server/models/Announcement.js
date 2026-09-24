import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, required: true, enum: ['academic', 'exam', 'registration', 'event', 'general'] },
  message: { type: String, required: true, trim: true, maxlength: 1000 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model('Announcement', announcementSchema);
