import mongoose from 'mongoose';

const informationSchema = new mongoose.Schema({
  category: {
    type: String,
    required: true,
    enum: [
      'academic_calendar', 'exam_timetable', 'registration_guide',
      'department_information', 'important_contacts', 'security_contact',
      'medical_contact', 'portal_help', 'payment_help', 'hostel_information',
      'student_affairs', 'about_campustel', 'how_it_works',
    ],
  },
  title: { type: String, required: true, trim: true, maxlength: 100 },
  content: { type: String, required: true, trim: true, maxlength: 3000 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model('Information', informationSchema);
