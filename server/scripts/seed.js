import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';
import Information from '../models/Information.js';
import { logError } from '../utils/logError.js';

// Fixed IDs identify only these demo records. Reruns do not delete user records,
// incident reports or support requests, and do not add duplicate demo content.
const announcements = [
  { _id: 'ca0000000000000000000001', title: 'Demo: Course Adviser Meetings', category: 'academic', message: 'Meet your course adviser this week to confirm your semester courses.' },
  { _id: 'ca0000000000000000000002', title: 'Demo: Registration Deadline', category: 'registration', message: 'Course registration closes Friday, 25 September.' },
  { _id: 'ca0000000000000000000003', title: 'Demo: Exam Notice', category: 'exam', message: 'CSC 101 exam: 5 October, 9 AM, Hall A. Bring your student ID.' },
  { _id: 'ca0000000000000000000004', title: 'Demo: Campus Innovation Day', category: 'event', message: 'Join student project demos on 3 October at the Student Centre, 10 AM.' },
  { _id: 'ca0000000000000000000005', title: 'Demo: Library Hours', category: 'general', message: 'The library reading room opens 8 AM to 8 PM on weekdays.' },
];

const opportunities = [
  { _id: 'cb0000000000000000000001', title: 'Demo: TechFuture Scholarship', type: 'scholarship', description: 'Scholarship for university students interested in technology.', deadline: '2026-09-30' },
  { _id: 'cb0000000000000000000002', title: 'Demo: Campus ICT Internship', type: 'internship', description: 'Practise IT support with the campus ICT team. Open to second-year students.', deadline: '2026-10-10' },
  { _id: 'cb0000000000000000000003', title: 'Demo: Campus Coding Circle', type: 'tech', description: 'Learn JavaScript with other students on Wednesdays at the ICT lab.', deadline: '2026-10-15' },
  { _id: 'cb0000000000000000000004', title: 'Demo: Student Innovation Challenge', type: 'competition', description: 'Build a team of up to four students and propose a solution to a campus problem.', deadline: '2026-10-20' },
  { _id: 'cb0000000000000000000005', title: 'Demo: CV Writing Workshop', type: 'training', description: 'Practise CV writing and interview skills at the Student Centre on Saturday.', deadline: '2026-10-02' },
];

const information = [
  {
    "_id": "cc0000000000000000000001",
    "category": "exam_timetable",
    "title": "Demo: Exam Timetable",
    "content": "First semester examinations begin 12 October 2026. Confirm your course schedule and venue with your department."
  },
  {
    "_id": "cc0000000000000000000002",
    "category": "academic_calendar",
    "title": "Demo: Academic Calendar",
    "content": "Course registration closes 25 September 2026. Lectures end 2 October 2026. Examinations begin 12 October 2026."
  },
  {
    "_id": "cc0000000000000000000003",
    "category": "registration_guide",
    "title": "Demo: Registration Guide",
    "content": "Log in to the student portal, confirm fees, register courses, submit to your level adviser for approval and print your registration form."
  },
  {
    "_id": "cc0000000000000000000004",
    "category": "department_information",
    "title": "Demo: Department Information",
    "content": "Department of Information Technology. Visit the departmental office Monday-Friday, 9:00 AM-4:00 PM for course and adviser enquiries."
  },
  {
    "_id": "cc0000000000000000000005",
    "category": "security_contact",
    "title": "Demo: Campus Security",
    "content": "Not a live emergency contact. Sample Campus Security number: 0800-000-0001. Use your university’s verified security contact."
  },
  {
    "_id": "cc0000000000000000000006",
    "category": "medical_contact",
    "title": "Demo: Medical Centre",
    "content": "Not a live emergency contact. Sample Medical Centre number: 0800-000-0002. Use your university’s verified medical contact."
  },
  {
    "_id": "cc0000000000000000000007",
    "category": "portal_help",
    "title": "Demo: ICT / Portal Support",
    "content": "For login problems, use the portal password reset or visit ICT Support. Sample contact: 0800-000-0003 (not a live number). Never share your password."
  },
  {
    "_id": "cc0000000000000000000008",
    "category": "payment_help",
    "title": "Demo: Payment Help",
    "content": "Confirm payment status on the student portal before paying again. For unresolved issues, visit Bursary with your payment reference and receipt."
  },
  {
    "_id": "cc0000000000000000000009",
    "category": "hostel_information",
    "title": "Demo: Hostel Information",
    "content": "Visit Student Affairs for hostel allocation assistance. Use Student Support > Submit Support Request > Hostel for maintenance or allocation issues."
  },
  {
    "_id": "cc000000000000000000000a",
    "category": "student_affairs",
    "title": "Demo: Student Affairs",
    "content": "Office hours: Monday-Friday, 9:00 AM-4:00 PM. Sample contact: 0800-000-0004 (not a live number). Visit for student welfare and hostel assistance."
  },
  {
    "_id": "cc000000000000000000000b",
    "category": "about_campustel",
    "title": "Demo: About CampusTel",
    "content": "CampusTel gives students campus information and support through USSD without mobile data."
  },
  {
    "_id": "cc000000000000000000000c",
    "category": "how_it_works",
    "title": "Demo: How It Works",
    "content": "Dial the CampusTel USSD code, choose a service and follow the menu. Read short information on screen or choose SMS for full details."
  }
];

try {
  await connectDatabase();
  for (const record of announcements) {
    await Announcement.updateOne({ _id: record._id }, {
      $setOnInsert: { ...record, isActive: true, createdAt: new Date(), updatedAt: new Date() },
    }, { upsert: true, runValidators: true, timestamps: false });
  }
  for (const record of opportunities) {
    await Opportunity.updateOne({ _id: record._id }, {
      $setOnInsert: { ...record, isActive: true, createdAt: new Date(), updatedAt: new Date() },
    }, { upsert: true, runValidators: true, timestamps: false });
  }
  for (const record of information) {
    // Do not seed over a category already configured by the university.
    await Information.updateOne({ category: record.category }, {
      $setOnInsert: { ...record, isActive: true, createdAt: new Date(), updatedAt: new Date() },
    }, { upsert: true, runValidators: true, timestamps: false });
  }
  console.log('Demo seed complete: 5 announcements, 5 opportunities and 12 information categories. Existing records were kept.');
} catch (error) {
  logError('Demo seed failed', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
