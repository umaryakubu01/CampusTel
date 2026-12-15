import mongoose from 'mongoose';

const incidentReportSchema = new mongoose.Schema({
  reference: { type: String, required: true, unique: true },
  phoneNumber: { type: String, required: true, match: /^\+?[0-9]{7,15}$/ },
  incidentType: { type: String, required: true, enum: ['Theft', 'Harassment', 'Accident', 'Security Threat', 'Other', 'Medical Emergency', 'Accident Requiring Medical Attention'] },
  domain: { type: String, enum: ['security', 'medical'], default: 'security' },
  referralTo: { type: String, enum: ['security', 'medical'], default: undefined },
  referralBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  referredAt: Date,
  location: { type: String, required: true, enum: ['Hostel', 'Male Hostel - Block A', 'Male Hostel - Block B', 'Male Hostel - Block C', 'Female Hostel - Block A', 'Female Hostel - Block B', 'Female Hostel - Block C', 'Lecture Area', 'Library', 'School Gate', 'Other'] },
  status: { type: String, enum: ['pending', 'reviewing', 'resolved'], default: 'pending' },
  adminNote: { type: String, trim: true, maxlength: 1000, default: '' },
  statusHistory: [{
    _id: false,
    status: { type: String, enum: ['pending', 'reviewing', 'resolved'], required: true },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    changedAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true });
incidentReportSchema.index({ domain: 1, status: 1, createdAt: -1 });

export default mongoose.model('IncidentReport', incidentReportSchema);
