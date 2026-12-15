export function publicAdmin(admin) {
  return { id: String(admin._id), name: admin.name, email: admin.email, role: admin.role,
    mustChangePassword: Boolean(admin.mustChangePassword),
    ...(admin.departmentId ? { departmentId: String(admin.departmentId) } : {}) };
}

export function jwtSettings() {
  const secret = process.env.JWT_SECRET?.trim();
  const expiresIn = process.env.JWT_EXPIRES_IN?.trim() || '8h';
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32
    || !/^[1-9]\d*(s|m|h|d)$/.test(expiresIn)) {
    const error = new Error('Admin authentication is not configured.');
    error.status = 503;
    error.publicMessage = error.message;
    throw error;
  }
  return { secret, expiresIn, issuer: 'campustel-admin', audience: 'campustel-dashboard' };
}
