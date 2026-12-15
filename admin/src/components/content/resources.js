import * as announcements from '../../services/announcementService';
import * as opportunities from '../../services/opportunityService';
import * as information from '../../services/informationService';

export const label = value => value.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
export const contentResources = [
  { path: '/announcements', title: 'Announcements', singular: 'Announcement', category: 'category',
    categories: ['academic', 'exam', 'registration', 'event', 'general', 'department', 'security', 'medical', 'support'], body: 'message', maxLength: 1000,
    ...announcements },
  { path: '/opportunities', title: 'Opportunities', singular: 'Opportunity', category: 'type',
    categories: ['scholarship', 'internship', 'tech', 'competition', 'training'], body: 'description', maxLength: 1000,
    ...opportunities },
  { path: '/information', title: 'Campus Information', singular: 'Campus information', category: 'category',
    categories: ['academic_calendar', 'exam_timetable', 'registration_guide', 'department_information', 'important_contacts',
      'security_contact', 'medical_contact', 'portal_help', 'payment_help', 'hostel_information', 'student_affairs', 'about_campustel', 'how_it_works'],
    body: 'content', maxLength: 3000, ...information },
];
