import express from 'express';
import cors from 'cors';
import ussdRoutes from './routes/ussdRoutes.js';

import { adminErrorHandler } from './utils/adminApi.js';
import adminAuthRoutes from './routes/adminAuthRoutes.js';
import adminDashboardRoutes from './routes/adminDashboardRoutes.js';
import adminIncidentRoutes from './routes/adminIncidentRoutes.js';
import adminSupportRoutes from './routes/adminSupportRoutes.js';
import adminAnnouncementRoutes from './routes/adminAnnouncementRoutes.js';
import adminOpportunityRoutes from './routes/adminOpportunityRoutes.js';
import adminInformationRoutes from './routes/adminInformationRoutes.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.json({ success: true, message: 'CampusTel API is running' });
});

app.use('/api/ussd', ussdRoutes);

// Admin responses include tokens and student records; prevent intermediary caching.
app.use('/api/admin', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/admin/auth', adminAuthRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/admin/incidents', adminIncidentRoutes);
app.use('/api/admin/support', adminSupportRoutes);
app.use('/api/admin/announcements', adminAnnouncementRoutes);
app.use('/api/admin/opportunities', adminOpportunityRoutes);
app.use('/api/admin/information', adminInformationRoutes);
app.use('/api/admin', adminErrorHandler);

export default app;
