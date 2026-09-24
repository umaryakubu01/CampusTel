// Log the actual error name/message, without connection strings or credentials.
export function logError(context, error) {
  let message = String(error?.message || 'Unknown error');
  const uri = process.env.MONGODB_URI;
  if (uri) message = message.split(uri).join('[MongoDB URI hidden]');
  message = message.replace(/mongodb(?:\+srv)?:\/\/[^\s"']+/gi, '[MongoDB URI hidden]');
  // Mongoose validation errors can contain submitted values; omit those values.
  if (error?.name === 'ValidationError') {
    message = `Invalid fields: ${Object.keys(error.errors || {}).join(', ')}`;
  }
  console.error(`${context}: ${error?.name || 'Error'}: ${message}`);
}
