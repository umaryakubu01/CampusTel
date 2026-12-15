import mongoose from 'mongoose';
import { academicSession, semesters } from './academicFields.js';

const schema = new mongoose.Schema({
  _id: { type: String, enum: ['current'], default: 'current' },
  currentAcademicSession: academicSession,
  currentSemester: { type: String, required: true, enum: semesters },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
}, { timestamps: true });
export default mongoose.model('AcademicSettings', schema);
