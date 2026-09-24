import { randomBytes } from 'node:crypto';

// Ten hex characters give each prefix over a trillion possible references.
export function generateIncidentReference() {
  return `CT-${randomBytes(5).toString('hex').toUpperCase()}`;
}

export function generateSupportTicket() {
  return `SUP-${randomBytes(5).toString('hex').toUpperCase()}`;
}
