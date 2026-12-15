import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Admin from '../models/Admin.js';
import { bootstrapSuperAdmin } from '../services/adminManagementService.js';
import { logError } from '../utils/logError.js';
try {
  if (process.env.ADMIN_BOOTSTRAP_CONFIRM !== 'BOOTSTRAP_SUPER_ADMIN' || !process.env.ADMIN_EMAIL) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_BOOTSTRAP_CONFIRM=BOOTSTRAP_SUPER_ADMIN after reviewing the selected account.');
  }
  await connectDatabase();
  await Admin.init();
  await bootstrapSuperAdmin({ email: process.env.ADMIN_EMAIL, name: process.env.ADMIN_NAME,
    password: process.env.ADMIN_PASSWORD, confirmed: process.env.ADMIN_BOOTSTRAP_CONFIRM });
  console.log('Selected Super Admin bootstrapped successfully.');
} catch (error) {
  logError('Super Admin bootstrap failed', error);
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
