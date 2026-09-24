import { updateRecordStatus } from '../services/adminStatusService.js';
import IncidentReport from '../models/IncidentReport.js';
import { listRecords, recordDetails } from '../utils/adminApi.js';

export function list(req, res) {
  return listRecords(req, res, IncidentReport, {
    filters: { status: 'status', type: 'incidentType' },
    searchFields: ['reference', 'phoneNumber', 'location', 'incidentType'],
  });
}

export function details(req, res) {
  return recordDetails(req, res, IncidentReport);
}

export function updateStatus(req, res) {
  return updateRecordStatus(req, res, IncidentReport, {
    reviewing: record => `CampusTel: Your incident report ${record.reference} is now under review.`,
    resolved: record => `CampusTel: Your incident report ${record.reference} has been resolved.`,
  });
}
