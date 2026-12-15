import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { transferSuperAdmin } from '../services/adminManagementService.js';

try {
  await connectDatabase();
  const admin = await transferSuperAdmin({ fromEmail: process.env.ADMIN_FROM_EMAIL,
    toEmail: process.env.ADMIN_TO_EMAIL, confirmed: process.env.ADMIN_TRANSFER_CONFIRM });
  console.log(`Super Admin ownership transferred to ${admin.email}. The prior account is inactive.`);
} catch (error) {
  console.error(error.publicMessage || 'Super Admin transfer failed.');
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
