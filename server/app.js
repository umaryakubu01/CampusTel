import express from "express";
import cors from "cors";
import ussdRoutes from "./routes/ussdRoutes.js";

import { adminErrorHandler } from "./utils/adminApi.js";
import adminAuthRoutes from "./routes/adminAuthRoutes.js";
import adminDashboardRoutes from "./routes/adminDashboardRoutes.js";
import adminIncidentRoutes from "./routes/adminIncidentRoutes.js";
import adminSupportRoutes from "./routes/adminSupportRoutes.js";
import adminAnnouncementRoutes from "./routes/adminAnnouncementRoutes.js";
import adminOpportunityRoutes from "./routes/adminOpportunityRoutes.js";
import adminInformationRoutes from "./routes/adminInformationRoutes.js";

import adminFoundationRoutes from "./routes/adminFoundationRoutes.js";
import adminTimetableRoutes from "./routes/adminTimetableRoutes.js";
import adminContactRoutes from "./routes/adminContactRoutes.js";
import adminOverviewRoutes from "./routes/adminOverviewRoutes.js";
import { contactRoutes } from './routes/adminCampusContactRoutes.js';

const app = express();
const allowedOrigins = [
  "http://localhost:5173",
  "http://192.168.1.20:5173",
  "http://127.0.0.1:5173",
];

app.use(
  cors({
    origin: allowedOrigins,
  }),
);
// Timetable entry arrays can exceed Express's 100 KB default; keep the larger
// JSON limit scoped to authorized timetable endpoints.
app.use("/api/admin/timetables", express.json({ limit: "1mb" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.json({ success: true, message: "CampusTel API is running" });
});

app.use("/api/ussd", ussdRoutes);

// Admin responses include tokens and student records; prevent intermediary caching.
app.use("/api/admin", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/admin/auth", adminAuthRoutes);
app.use("/api/admin/dashboard", adminDashboardRoutes);
app.use("/api/admin/incidents", adminIncidentRoutes);
app.use("/api/admin/support", adminSupportRoutes);
app.use("/api/admin/announcements", adminAnnouncementRoutes);
app.use("/api/admin/opportunities", adminOpportunityRoutes);
app.use("/api/admin/information", adminInformationRoutes);
app.use("/api/admin/overview", adminOverviewRoutes);
app.use('/api/admin/security-contacts', contactRoutes('security_admin'));
app.use('/api/admin/medical-contacts', contactRoutes('medical_admin'));
app.use('/api/admin/support-contacts', contactRoutes('support_admin'));
app.use("/api/admin/timetables", adminTimetableRoutes);
app.use("/api/admin/contacts", adminContactRoutes);
app.use("/api/admin", adminFoundationRoutes);
app.use("/api/admin", adminErrorHandler);

export default app;
