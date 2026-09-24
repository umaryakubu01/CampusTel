import mongoose from 'mongoose';

const supportRequestSchema = new mongoose.Schema({
  ticket: { type: String, required: true, unique: true },
  phoneNumber: { type: String, required: true, match: /^\+?[0-9]{7,15}$/ },
  topic: { type: String, required: true, enum: ['Registration', 'School Portal', 'Payment', 'Hostel', 'Other'] },
  status: { type: String, enum: ['open', 'in_progress', 'closed'], default: 'open' },
  adminNote: { type: String, trim: true, maxlength: 1000, default: '' },
  statusHistory: [{
    _id: false,
    status: { type: String, enum: ['open', 'in_progress', 'closed'], required: true },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    changedAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true });

export default mongoose.model('SupportRequest', supportRequestSchema);
