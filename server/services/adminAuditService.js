import AdminAudit from '../models/AdminAudit.js';
import mongoose from 'mongoose';

// Deliberately fixed metadata only: never pass request bodies, passwords, notes or medical details.
export async function audit(actorId, action, targetType, targetId, session) {
  if (mongoose.connection.readyState !== 1) return;
  await AdminAudit.create([{ actorId, action, targetType, targetId }], session ? { session } : {});
}
