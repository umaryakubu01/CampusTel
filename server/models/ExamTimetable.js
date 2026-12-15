import mongoose from 'mongoose';
import { academicSession, semesters, level } from './academicFields.js';
const ref = model => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true });
const time = { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ };
const entry = new mongoose.Schema({
  courseCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 30, match: /^[A-Z0-9][A-Z0-9-]{1,29}$/ },
  courseTitle: { type: String, required: true, trim: true, maxlength: 200 },
  // Calendar dates deliberately avoid timezone conversions and JS date rollover.
  examDate: { type: String, required: true, validate: value => /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value },
  startTime: time, endTime: time,
  venue: { type: String, required: true, trim: true, maxlength: 200 },
});
entry.pre('validate', function () {
  if (this.startTime >= this.endTime) this.invalidate('endTime', 'End time must follow start time.');
});
const schema = new mongoose.Schema({
  departmentId: ref('Department'), level, academicSession,
  semester: { type: String, required: true, enum: semesters },
  status: { type: String, enum: ['draft', 'published', 'unpublished'], default: 'draft' },
  publishedAt: Date, publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  createdBy: ref('Admin'), updatedBy: ref('Admin'),
  entries: { type: [entry], default: [], validate: {
    validator: entries => entries.length <= 1000 && new Set(entries.map(e => e.courseCode)).size === entries.length,
    message: 'At most 1000 entries with distinct course codes are allowed.',
  } },
  draftRevision: { entries: { type: [entry], default: [] }, startedAt: Date, startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' } },
  previousVersions: [{ _id: false, entries: [entry], publishedAt: Date, publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' } }],
}, { timestamps: true, optimisticConcurrency: true });
schema.pre('validate', function () {
  if (this.status === 'published' && (!this.entries.length || !this.publishedAt || !this.publishedBy)) {
    this.invalidate('status', 'Published timetables require entries, publishedAt and publishedBy.');
  }
});
schema.index({ departmentId: 1, level: 1, academicSession: 1, semester: 1 }, { unique: true });
export default mongoose.model('ExamTimetable', schema);
