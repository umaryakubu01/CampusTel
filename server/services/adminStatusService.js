import { sendSms } from './smsService.js';
import { badRequest } from '../utils/adminApi.js';
import { audit } from './adminAuditService.js';

// Both resources use the same validation, atomic update and notification order.
export async function updateRecordStatus(req, res, Model, messages, { scope = {}, transform = value => value } = {}) {
  const { status, note } = req.body || {};
  if (typeof status !== 'string' || !Model.schema.path('status').enumValues.includes(status)) {
    throw badRequest('Invalid status.');
  }
  if (note !== undefined && (typeof note !== 'string' || note.length > 1000)) {
    throw badRequest('Admin note must be text of at most 1000 characters.');
  }
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Record not found.' });
  }
  const record = await Model.findById(req.params.id);
  if (!record || scope.domain === 'medical' && record.domain !== 'medical'
    || scope.domain?.$ne === 'medical' && record.domain === 'medical')
    return res.status(404).json({ success: false, message: 'Record not found.' });
  if (record.status === status) {
    return res.json({ success: true, changed: false, data: transform(record.toObject?.() || record), message: 'Status unchanged. No changes made.' });
  }
  const trimmedNote = note?.trim();
  // Match the status we read so concurrent requests cannot repeat a transition
  // or overwrite a status changed by another administrator.
  const updated = await Model.findOneAndUpdate({ _id: record._id, status: record.status, ...scope }, {
    $set: { status, ...(trimmedNote !== undefined ? { adminNote: trimmedNote } : {}) },
    $push: { statusHistory: { status, note: trimmedNote ?? '', changedAt: new Date() } },
  }, { returnDocument: 'after', runValidators: true });
  if (!updated) {
    return res.status(409).json({ success: false, message: 'This record changed. Refresh it and try again.' });
  }
  if (req.admin) await audit(req.admin._id, 'status.update', Model.modelName, updated._id);
  const message = messages[status]?.(updated);
  const notification = message ? (await sendSms({ to: updated.phoneNumber, message })).success ? 'accepted' : 'failed' : 'not_sent';
  res.json({ success: true, changed: true, data: transform(updated.toObject?.() || updated), notification,
    message: notification === 'failed' ? 'Status updated. SMS notification could not be confirmed.' : 'Status updated successfully.' });
}
