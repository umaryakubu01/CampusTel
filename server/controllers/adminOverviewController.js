import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import ExamTimetable from '../models/ExamTimetable.js';
import DepartmentContact from '../models/DepartmentContact.js';
import AcademicSettings from '../models/AcademicSettings.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import CampusContact from '../models/CampusContact.js';

export async function overview(req, res) {
  const role = req.admin.role === 'super_admin' && ['security', 'medical', 'support'].includes(req.query.view)
    ? `${req.query.view}_admin` : req.admin.role;
  let data;
  if (role === 'super_admin') {
    const [departments, administrators, publishedTimetables, pendingIncidents, openSupport, recentAdministrators] = await Promise.all([
      Department.countDocuments(), Admin.countDocuments({ isActive: true }),
      ExamTimetable.countDocuments({ status: 'published' }), IncidentReport.countDocuments({ status: 'pending', domain: { $ne: 'medical' } }),
      SupportRequest.countDocuments({ status: 'open' }),
      Admin.find({ lastLogin: { $exists: true } }).select('name role lastLogin').sort({ lastLogin: -1 }).limit(5).lean(),
    ]);
    data = { role, stats: { departments, administrators, publishedTimetables, pendingIncidents, openSupport }, recentAdministrators };
  } else if (role === 'department_admin') {
    const departmentId = req.admin.departmentId;
    const [department, settings, timetables, publishedTimetables, draftTimetables, activeContacts] = await Promise.all([
      Department.findOne({ _id: departmentId, isActive: true }).select('name code faculty').lean(),
      AcademicSettings.findById('current').lean(), ExamTimetable.countDocuments({ departmentId }),
      ExamTimetable.countDocuments({ departmentId, status: 'published' }),
      ExamTimetable.countDocuments({ departmentId, status: 'draft' }),
      DepartmentContact.countDocuments({ departmentId, isActive: true }),
    ]);
    // adminAuth also checks active department; do not leak an unscoped fallback.
    if (!department) return res.status(403).json({ success: false, message: 'Department access is inactive.' });
    data = { role, department, academicSettings: settings, stats: { timetables, publishedTimetables, draftTimetables, activeContacts } };
  } else if (role === 'security_admin' || role === 'medical_admin') {
    const filter = role === 'medical_admin' ? { domain: 'medical' } : { domain: { $ne: 'medical' } };
    const [total, pending, reviewing, resolved, recentIncidents, administrators, medicalContacts] = await Promise.all([
      IncidentReport.countDocuments(filter), IncidentReport.countDocuments({ ...filter, status: 'pending' }),
      IncidentReport.countDocuments({ ...filter, status: 'reviewing' }), IncidentReport.countDocuments({ ...filter, status: 'resolved' }),
      IncidentReport.find(filter).select(role === 'medical_admin' ? 'reference incidentType status createdAt' : 'reference incidentType location status createdAt').sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
      Admin.countDocuments({ role, isActive: true, archivedAt: null }),
      role === 'medical_admin' ? CampusContact.countDocuments({ domain: 'medical', isActive: true, status: 'published' }) : Promise.resolve(0),
    ]);
    data = { role, stats: { total, pending, reviewing, resolved, administrators, medicalContacts }, recentIncidents };
  } else {
    const [total, open, inProgress, closed, recentSupportRequests, administrators] = await Promise.all([
      SupportRequest.countDocuments(), SupportRequest.countDocuments({ status: 'open' }),
      SupportRequest.countDocuments({ status: 'in_progress' }), SupportRequest.countDocuments({ status: 'closed' }),
      SupportRequest.find().select('ticket topic status createdAt').sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
      Admin.countDocuments({ role: 'support_admin', isActive: true, archivedAt: null }),
    ]);
    data = { role, stats: { total, open, inProgress, closed, administrators }, recentSupportRequests };
  }
  res.json({ success: true, data });
}
