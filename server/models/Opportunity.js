import mongoose from 'mongoose';

const opportunitySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  type: { type: String, required: true, enum: ['scholarship', 'internship', 'tech', 'competition', 'training'] },
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  deadline: { type: Date, required: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model('Opportunity', opportunitySchema);
