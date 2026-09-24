import 'dotenv/config';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import { connectDatabase } from '../config/db.js';
import { logError } from '../utils/logError.js';

try {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!name || !email || !password) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required.');
  }
  const admin = new Admin({ name, email, password });
  await admin.validate();
  await connectDatabase();
  await Admin.init();
  if (await Admin.exists({ email })) {
    console.log('Admin already exists. No changes made.');
  } else {
    await admin.save();
    console.log('Admin created successfully.');
  }
} catch (error) {
  if (error.code === 11000 && error.keyPattern?.email) {
    console.log('Admin already exists. No changes made.');
  } else {
    logError('Admin creation failed', error);
    process.exitCode = 1;
  }
} finally {
  await mongoose.disconnect();
}
