import { updateRecordStatus } from '../services/adminStatusService.js';
import SupportRequest from '../models/SupportRequest.js';
import { listRecords, recordDetails } from '../utils/adminApi.js';

export function list(req, res) {
  return listRecords(req, res, SupportRequest, {
    filters: { status: 'status', topic: 'topic' },
    searchFields: ['ticket', 'phoneNumber', 'topic'],
  });
}

export function details(req, res) {
  return recordDetails(req, res, SupportRequest);
}

export function updateStatus(req, res) {
  return updateRecordStatus(req, res, SupportRequest, {
    in_progress: record => `CampusTel: Your support request ${record.ticket} is now in progress.`,
    closed: record => `CampusTel: Your support request ${record.ticket} has been closed.`,
  });
}
