export function continueSession(message) {
  return `CON ${message}`;
}

export function endSession(message) {
  return `END ${message}`;
}
