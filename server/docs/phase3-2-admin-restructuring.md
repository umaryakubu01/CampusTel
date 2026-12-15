# CampusTel Phase 3.2 administrator restructuring

## Roles and permissions

| Resource | Super Admin | Department Admin | Security Admin | Medical Admin | Support Admin |
|---|---|---|---|---|---|
| Accounts, departments, academic settings | Manage; one designated Super Admin | Read assigned department and settings | Read settings | Read settings | Read settings |
| Exam timetables | Read published across departments | Create, import, revise, publish and manage assigned department | None | None | None |
| Department contacts | Read-only directory across departments | Manage assigned department | None | None | None |
| Incidents | Security details and medical operational summaries | None | Manage security incidents; redacted referred medical summary | Manage medical incidents and referred security reports | None |
| Security, medical, support contacts | Manage each domain | None | Security only | Medical only | Support only |
| Support requests | Manage | None | None | None | Manage |
| Announcements | Publish General only; view all | Publish assigned department only | Publish Security only | Publish Clinic only | Publish Support only |

Backend route middleware enforces the matrix; service and query scopes enforce ownership, department isolation and medical field protection. Frontend guards and action visibility mirror those rules. `medical_admin` is included in the existing login and first-login password flow. The designated Super Admin unique index remains in place.

## Medical routing and privacy

Emergency Services retains **1 Report an Incident, 2 Important Contacts, 0 Back** in English and Hausa. The existing incident categories remain. Report Incident adds **6 Medical Emergency** and **7 Accident Requiring Medical Attention**; both save one `IncidentReport` with `domain: medical`. Historical reports with no domain remain security reports. Reference generation, confirmation and acknowledgement SMS remain unchanged. A medical report exposes full detail only to Medical Admin. Super Admin and a Security Admin receiving an explicit referral see reference, type, status and timestamps with location marked confidential; phone, internal note and note history text are removed from API responses. The owning Security or Medical Admin may refer a report to the other team through `POST /api/admin/incidents/:id/referral` with `{ "to": "medical" }` or `{ "to": "security" }`. The original report is retained, and the referral records actor and time. Referral does not grant the receiving team status-update rights.

`CampusContact` now supports a medical domain. Medical Admin can publish medical contacts; the Medical Emergency USSD contact option reads only active, published medical-domain records. Existing security-domain Medical Emergency contacts are retained for review but are no longer served through that option. Create and publish replacement clinic contacts before relying on the public menu. No production contact record is changed automatically.

The School Clinic dashboard shows total, pending and resolved medical incidents, active published medical-contact count, recent references and clinic actions. Super Admin's Medical Emergency Overview replaces the fourth card with the active Medical Admin count and shows only operational incident fields. Security and Support overviews similarly include active role-admin counts and recent records from their own collections.

## Announcements and historical records

New `Announcement` fields are `scope`, `departmentId`, `publicationStatus`, `createdBy` and `updatedBy`. New records start as drafts, require an explicit publish action and remain inactive in USSD when unpublished or `isActive: false`. The server assigns scope from the authenticated role; Department Admin's department is taken from the account. A role cannot publish another role's record, including Super Admin. The list API supports `view=published` and `view=mine`; the dashboard separates those views. Super Admin can inspect all records for oversight. Other admins see published General announcements and their own scoped records. The five existing Campus Updates categories continue to show active historical announcements with no scope as legacy General content. New General records must also be published. The menu adds Department, Security, Clinic and Support announcement selections; Department validates an active department code before reading its published records. Existing SMS detail behavior remains.

For API compatibility, `DELETE /api/admin/announcements/:id` remains available to the owning role but archives the announcement by making it inactive and unpublished. It retains the record and its audit reference.

No legacy announcement is silently reclassified. Records without `scope` stay in place and remain readable under the explicit legacy-General compatibility rule. They cannot be edited through a role-scoped publishing API until an operator reviews and explicitly migrates them. To migrate a reviewed record, first back up its document and record its `_id`, category and `isActive` value. Set `scope: 'general'`, `publicationStatus: 'published'` only if it was active (otherwise `unpublished`), and `updatedBy` to the reviewed Super Admin account. The reverse operation restores the backed-up document fields. Perform this only in a controlled database maintenance window; this phase does not run a migration or touch production data.

## Accounts and audit

Super Admin can search/filter accounts by role, department and status, and archive a sub-admin using `DELETE /api/admin/administrators/:id`. This is a soft archive: the account remains in MongoDB with `archivedAt`, `isActive: false` and an incremented `tokenVersion`. Deactivation and reactivation also increment `tokenVersion`, immediately invalidating prior JWTs. Archived accounts cannot log in or be reactivated through ordinary management. The sole Super Admin cannot be archived, demoted or deactivated. Created Medical Admins must change their temporary password on first login, like the other sub-admin roles. Existing references to creators and prior records remain intact.

`AdminAudit` stores fixed actor, action, target and timestamp metadata for account creation/activation/deactivation/archive, announcement changes/publication, contact changes, timetable revision/publication, incident referral and incident/support status changes. Passwords, request bodies and confidential medical details are not stored in the audit collection.

## Timetables and department directory

Only Department Admin may create, import, edit, publish or unpublish timetables. A published timetable remains the student-facing version while a Department Admin starts and edits `draftRevision.entries`. Explicit publication validates and atomically swaps the revised entries into the live version; `previousVersions` retains the prior publication. The unique timetable key and existing USSD query continue to expose one published version. Super Admin list/detail APIs enforce `status: published` and remove draft revisions and historical versions from responses. The Super Admin UI has no creation, import, draft, edit or publication controls. The Phase 3.1 Draft Timetables tab remains for Department Admin.

Super Admin's Department Contacts directory is read-only and searches name, office, department name or code. It filters by department, contact type, active status and approval/publication status. Department Admin retains assigned-department contact management and student USSD lookup remains based on active approved contacts.

## Local testing and deployment preparation

Run the backend suite with a disposable loopback MongoDB replica set and a `campustel_test_*` database through `TEST_MONGODB_URI`, for example the repository's existing local test harness. From `admin`, run `npm test` and `npm run build`. The Phase 3.2 database test covers the five-role boundary, medical password change and referral privacy, public contacts, scoped announcements and USSD, published timetable revisions, read-only directory and account archival. The browser tests cover Medical Admin navigation, Super Admin timetable controls and Department Admin announcements. The live-backend Playwright test is skipped unless its separate live-test setup is supplied.

Before using this release with existing data, review legacy announcements and security-domain Medical Emergency contacts. Back up the database through normal operations. This phase applies no production migration, reset, commit, push or deployment. It changes only application schema definitions and code; MongoDB creates the new supporting indexes when the server starts.

## Verification and operational limits

On 13 November 2026, the complete backend suite passed **56/56** using a disposable loopback MongoDB replica set. The complete Playwright suite passed **54 tests**, with its configured live-backend test skipped, using `npx playwright test --timeout=90000`; the default 30-second limit intermittently timed out during slow local Vite page loads. `npm run build` passed. No production database or real SMS transport was used.

The browser suite uses API fixtures and does not replace a manual end-to-end check against a local backend and the Africa's Talking sandbox. A contact in the old security-domain Medical Emergency category needs explicit review and replacement in the medical domain before clinic numbers appear in USSD. Historical announcements remain readable through the legacy-General compatibility rule until each record is reviewed for migration. Audit writes for contacts, announcements and incident status follow the resource write; if audit storage fails after that write, the API can return an error even though the resource changed. Operators should inspect the record before retrying such a request.

## Phase 3.2 files

Backend additions: `models/AdminAudit.js`, `services/adminAuditService.js`, `tests/phase3-2.database.test.js`, this document. Backend updates: `models/Admin.js`, `Announcement.js`, `IncidentReport.js`, `CampusContact.js`, `ExamTimetable.js`; `controllers/adminAnnouncementController.js`, `adminCampusContactController.js`, `adminContactController.js`, `adminFoundationController.js`, `adminIncidentController.js`, `adminOverviewController.js`, `adminTimetableController.js`; `services/adminManagementService.js`, `adminStatusService.js`, `ussdService.js`; `middleware/adminAuth.js`, `adminRoles.js`; the affected admin routes, `app.js`, `server.js`, `utils/adminApi.js` and affected older tests. Frontend addition: `tests/phase3-2.spec.js`. Frontend updates: `App.jsx`, `routes/permissions.js`, `components/layout/Sidebar.jsx`, `components/management/RecordDetails.jsx` and `resources.js`, `components/content/ContentForm.jsx`, `ContentList.jsx` and `resources.js`, `pages/Administration/ManagementPage.jsx`, `pages/Contacts/CampusContacts.jsx`, `pages/Department/Timetables.jsx`, `TimetableEditor.jsx` and `Contacts.jsx`, `pages/Overview/RoleOverview.jsx`, `services/announcementService.js`, `incidentService.js`, `phase2Service.js`, and affected browser tests.
