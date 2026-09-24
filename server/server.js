import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { connectDatabase } from './config/db.js';
import IncidentReport from './models/IncidentReport.js';
import SupportRequest from './models/SupportRequest.js';
import { logError } from './utils/logError.js';

const port = process.env.PORT || 5000;

try {
  await connectDatabase();
  // Wait for the unique reference indexes before accepting submissions.
  await Promise.all([IncidentReport.init(), SupportRequest.init()]);
  const server = app.listen(port, () => {
    console.log(`CampusTel server running on http://localhost:${port}`);
  });
  server.on('error', async (error) => {
    logError('CampusTel could not start. Check whether the port is already in use', error);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
} catch (error) {
  logError('CampusTel did not start', error);
  await mongoose.disconnect();
  process.exitCode = 1;
}
