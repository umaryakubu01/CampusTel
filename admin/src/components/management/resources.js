import { getIncidents, getIncident, updateIncidentStatus } from '../../services/incidentService';
import { getSupportRequests, getSupportRequest, updateSupportStatus } from '../../services/supportService';

// Only incident/support presentation differs; list and status interactions match.
export const incidentResource = {
  title: 'Incidents', singular: 'Incident', path: '/incidents',
  subtitle: 'View and manage incident reports from students.',
  referenceField: 'reference', referenceLabel: 'Reference',
  categoryField: 'incidentType', categoryLabel: 'Type', filterKey: 'type', filterLabel: 'Incident Type',
  categories: ['Theft', 'Harassment', 'Accident', 'Security Threat', 'Other', 'Medical Emergency', 'Accident Requiring Medical Attention'],
  statuses: [['pending', 'Pending'], ['reviewing', 'Reviewing'], ['resolved', 'Resolved']],
  searchPlaceholder: 'Search reference, phone or location',
  emptyTitle: 'No incidents found.', notFound: 'Incident not found.',
  list: getIncidents, get: getIncident, update: updateIncidentStatus,
};
export const supportResource = {
  title: 'Support Requests', singular: 'Support request', path: '/support',
  subtitle: 'View and manage student support requests.',
  referenceField: 'ticket', referenceLabel: 'Ticket',
  categoryField: 'topic', categoryLabel: 'Topic', filterKey: 'topic', filterLabel: 'Topic',
  categories: ['Registration', 'School Portal', 'Payment', 'Hostel', 'Other'],
  statuses: [['open', 'Open'], ['in_progress', 'In Progress'], ['closed', 'Closed']],
  searchPlaceholder: 'Search ticket, phone or topic',
  emptyTitle: 'No support requests found.', notFound: 'Support request not found.',
  list: getSupportRequests, get: getSupportRequest, update: updateSupportStatus,
};
