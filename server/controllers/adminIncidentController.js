import { updateRecordStatus } from '../services/adminStatusService.js';
import IncidentReport from '../models/IncidentReport.js';
import { listRecords, recordDetails, badRequest } from '../utils/adminApi.js';
import { apiError, validId } from '../services/adminManagementService.js';
import { audit } from '../services/adminAuditService.js';

const medical = { domain: 'medical' };
const security = { domain: { $ne: 'medical' } }; // Historical reports had no domain.
function scope(req, forWrite = false) {
  if (!req.admin) return {};
  if (req.admin.role === 'super_admin') return forWrite ? security : {};
  if (req.admin.role === 'medical_admin') return forWrite ? medical : { $or: [medical, { referralTo: 'medical' }] };
  return forWrite ? security : { $or: [security, { referralTo: 'security' }] };
}
function visible(req, item) {
  if (item.domain !== 'medical' || req.admin?.role === 'medical_admin') return item;
  const { phoneNumber, location, adminNote, statusHistory, ...summary } = item;
  return { ...summary, location: 'Confidential', statusHistory: statusHistory?.map(({ status, changedAt }) => ({ status, changedAt })) };
}
export function list(req, res) {
  return listRecords(req, res, IncidentReport, {
    scope: scope(req), filters: { status: 'status', type: 'incidentType' },
    searchFields: ['reference', 'incidentType', ...(req.admin?.role === 'medical_admin' ? ['phoneNumber', 'location'] : [])],
    transform: item => visible(req, item),
  });
}
export function details(req, res) {
  return recordDetails(req, res, IncidentReport, scope(req), item => visible(req, item));
}
export function updateStatus(req, res) {
  return updateRecordStatus(req, res, IncidentReport, {
    reviewing: record => `CampusTel: Your incident report ${record.reference} is now under review.`,
    resolved: record => `CampusTel: Your incident report ${record.reference} has been resolved.`,
  }, { scope: scope(req, true), transform: item => visible(req, item) });
}
export async function referral(req, res) {
  validId(req.params.id);
  const target = req.body?.to;
  if (!['security', 'medical'].includes(target) || !req.body || Object.keys(req.body).length !== 1) throw badRequest('Choose a referral team.');
  const owner = req.admin.role === 'medical_admin' ? 'medical' : 'security';
  if (req.admin.role === 'super_admin' || target === owner) throw apiError(403, 'Only the owning team may refer a report to the other team.');
  const record = await IncidentReport.findOneAndUpdate({ _id: req.params.id, ...scope(req, true) },
    { $set: { referralTo: target, referralBy: req.admin._id, referredAt: new Date() } }, { returnDocument: 'after' });
  if (!record) throw apiError(404, 'Incident not found.');
  await audit(req.admin._id, 'incident.refer', 'IncidentReport', record._id);
  res.json({ success: true, data: visible(req, record.toObject()) });
}
