import { badRequest, recordDetails } from '../utils/adminApi.js';

// Explicit fields and types: never pass a request body directly to MongoDB.
export function validateContent(Model, body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('Provide a content object.');
  const fields = ['title', 'isActive'];
  for (const field of ['category', 'type', 'message', 'description', 'content', 'deadline']) {
    if (Model.schema.path(field)) fields.push(field);
  }
  if (Object.keys(body).some(key => !fields.includes(key)) || !Object.keys(body).length) {
    throw badRequest('Provide only supported content fields.');
  }
  const values = {};
  for (const field of fields) {
    if (!Object.hasOwn(body, field)) {
      if (!partial && field !== 'isActive') throw badRequest(`${field} is required.`);
      continue;
    }
    const value = body[field];
    if (field === 'isActive') {
      if (typeof value !== 'boolean') throw badRequest('isActive must be a boolean.');
      values[field] = value;
    } else if (field === 'deadline') {
      // Accept a calendar date or an ISO timestamp; reject JavaScript date rollover.
      const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
      const date = typeof value === 'string' && pattern.test(value) ? new Date(value) : null;
      if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value.slice(0, 10)) {
        throw badRequest('Provide a valid deadline.');
      }
      values[field] = date;
    } else {
      const path = Model.schema.path(field);
      if (typeof value !== 'string' || !value.trim()
        || (path.options.maxlength && value.trim().length > path.options.maxlength)
        || (path.enumValues.length && !path.enumValues.includes(value))) {
        throw badRequest(`Invalid ${field}.`);
      }
      values[field] = value.trim();
    }
  }
  return values;
}

export function contentHandlers(Model, { singleton = false } = {}) {
  async function find(req, res) {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      res.status(404).json({ success: false, message: 'Record not found.' });
      return null;
    }
    const record = await Model.findById(req.params.id);
    if (!record) res.status(404).json({ success: false, message: 'Record not found.' });
    return record;
  }
  async function conflict(values, res, id) {
    if (!singleton || !values.isActive) return false;
    const duplicate = await Model.exists({ category: values.category, isActive: true, ...(id ? { _id: { $ne: id } } : {}) });
    if (!duplicate) return false;
    res.status(409).json({ success: false, message: 'This category already has active information. Edit or deactivate that record first.' });
    return true;
  }
  return {
    details: (req, res) => recordDetails(req, res, Model),
    async create(req, res) {
      const values = validateContent(Model, req.body);
      values.isActive ??= true;
      if (await conflict(values, res)) return;
      const data = await Model.create(values);
      res.status(201).json({ success: true, data });
    },
    async update(req, res) {
      const values = validateContent(Model, req.body, true);
      const record = await find(req, res);
      if (!record) return;
      if (await conflict({ ...record.toObject(), ...values }, res, record._id)) return;
      const data = await Model.findByIdAndUpdate(record._id, { $set: values }, { returnDocument: 'after', runValidators: true });
      if (!data) return res.status(404).json({ success: false, message: 'Record not found.' });
      res.json({ success: true, data });
    },
    async remove(req, res) {
      const record = await find(req, res);
      if (!record) return;
      const deleted = await Model.findByIdAndDelete(record._id);
      if (!deleted) return res.status(404).json({ success: false, message: 'Record not found.' });
      res.json({ success: true, message: 'Content deleted successfully.' });
    },
  };
}
