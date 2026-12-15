import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';
import Department from '../models/Department.js';
import Admin from '../models/Admin.js';
import ExamTimetable from '../models/ExamTimetable.js';

export async function dashboard(_req, res) {
  const [totalIncidents, pending, reviewing, resolved, totalSupport, open, inProgress, closed,
    activeAnnouncements, activeOpportunities, recentIncidents, recentSupportRequests,
    departments, administrators, publishedTimetables, recentAdministrators] = await Promise.all([
    IncidentReport.countDocuments(), IncidentReport.countDocuments({ status: 'pending' }),
    IncidentReport.countDocuments({ status: 'reviewing' }), IncidentReport.countDocuments({ status: 'resolved' }),
    SupportRequest.countDocuments(), SupportRequest.countDocuments({ status: 'open' }),
    SupportRequest.countDocuments({ status: 'in_progress' }), SupportRequest.countDocuments({ status: 'closed' }),
    Announcement.countDocuments({ isActive: true }), Opportunity.countDocuments({ isActive: true }),
    IncidentReport.find().sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
    SupportRequest.find().sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
    Department.countDocuments(), Admin.countDocuments({ isActive: true }), ExamTimetable.countDocuments({ status: 'published' }),
    Admin.find({ lastLogin: { $exists: true } }).select('name role lastLogin').sort({ lastLogin: -1 }).limit(5).lean(),
  ]);
  res.json({
    success: true,
    stats: {
      incidents: { total: totalIncidents, pending, reviewing, resolved },
      support: { total: totalSupport, open, inProgress, closed },
      announcements: { active: activeAnnouncements },
      opportunities: { active: activeOpportunities },
    },
    recentIncidents, recentSupportRequests,
    administration: { departments, administrators, publishedTimetables, pendingIncidents: pending, openSupport: open, recentAdministrators },
  });
}
