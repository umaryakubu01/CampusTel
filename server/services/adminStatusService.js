import { sendSms } from './smsService.js';
import { badRequest } from '../utils/adminApi.js';

// Both resources use the same validation, atomic update and notification order.
export async function updateRecordStatus(req, res, Model, messages) {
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
  if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });
  if (record.status === status) {
    return res.json({ success: true, changed: false, data: record, message: 'Status unchanged. No changes made.' });
  }
  const trimmedNote = note?.trim();
  // Match the status we read so concurrent requests cannot repeat a transition
  // or overwrite a status changed by another administrator.
  const updated = await Model.findOneAndUpdate({ _id: record._id, status: record.status }, {
    $set: { status, ...(trimmedNote !== undefined ? { adminNote: trimmedNote } : {}) },
    $push: { statusHistory: { status, note: trimmedNote ?? '', changedAt: new Date() } },
  }, { returnDocument: 'after', runValidators: true });
  if (!updated) {
    return res.status(409).json({ success: false, message: 'This record changed. Refresh it and try again.' });
  }
  const message = messages[status]?.(updated);
  if (message) await sendSms({ to: updated.phoneNumber, message });
  // Notification failure is handled by sendSms and never undoes this save.
  res.json({ success: true, changed: true, data: updated, message: 'Status updated successfully.' });
}
