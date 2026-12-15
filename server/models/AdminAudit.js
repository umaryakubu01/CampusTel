import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
  action: { type: String, required: true, maxlength: 80 },
  targetType: { type: String, required: true, maxlength: 80 },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });
schema.index({ targetType: 1, targetId: 1, createdAt: -1 });
export default mongoose.model('AdminAudit', schema);
