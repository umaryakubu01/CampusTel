export function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  error.publicMessage = message;
  return error;
}

function positiveInteger(value, fallback, field) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw badRequest(`Invalid ${field}.`);
  }
  return Number(value);
}

export async function listRecords(req, res, Model, { filters = {}, searchFields = [] } = {}) {
  const page = positiveInteger(req.query.page, 1, 'page');
  const limit = Math.min(positiveInteger(req.query.limit, 20, 'limit'), 100);
  if (page > 100000) throw badRequest('Page is too large.');
  const query = {};
  for (const [parameter, field] of Object.entries(filters)) {
    const value = req.query[parameter];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !Model.schema.path(field).enumValues.includes(value)) {
      throw badRequest(`Invalid ${parameter}.`);
    }
    query[field] = value;
  }
  if (req.query.isActive !== undefined) {
    if (!Model.schema.path('isActive') || !['true', 'false'].includes(req.query.isActive)) {
      throw badRequest('Invalid isActive.');
    }
    query.isActive = req.query.isActive === 'true';
  }
  if (req.query.search !== undefined) {
    if (typeof req.query.search !== 'string' || req.query.search.length > 100 || !searchFields.length) {
      throw badRequest('Invalid search.');
    }
    const search = req.query.search.trim();
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = searchFields.map(field => ({ [field]: { $regex: escaped, $options: 'i' } }));
    }
  }
  const [data, total] = await Promise.all([
    Model.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Model.countDocuments(query),
  ]);
  res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}

export async function recordDetails(req, res, Model) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Record not found.' });
  }
  const data = await Model.findById(req.params.id).lean();
  if (!data) return res.status(404).json({ success: false, message: 'Record not found.' });
  res.json({ success: true, data });
}

// Mounted only under /api/admin; existing USSD error handling is unchanged.
export function adminErrorHandler(error, _req, res, _next) {
  const status = [400, 503].includes(error.status) ? error.status : 500;
  if (status === 500) console.error('Admin API request failed. Check database availability.');
  res.status(status).json({
    success: false,
    message: status === 500 ? 'Admin service is temporarily unavailable. Please try again later.'
      : error.publicMessage || 'Invalid request.',
  });
}
