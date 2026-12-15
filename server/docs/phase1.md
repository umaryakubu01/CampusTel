# CampusTel Phase 1

Phase 1 adds backend administrator roles, department and account management, one academic configuration, and schemas for future departmental timetables and approved contacts. Existing USSD menus, submissions, SMS services, incident/support statuses, and frontend code are unchanged. The pre-existing `app.js` origin allowlist is preserved; the second unrestricted `cors()` call is removed.

## Permissions

| Resource | Super Admin | Department Admin | Security Admin | Support Admin |
| --- | --- | --- | --- | --- |
| Departments | List, create, update/deactivate | Read assigned active department | Denied | Denied |
| Administrator accounts | List, create, update/deactivate | Denied | Denied | Denied |
| Academic settings | Read/write | Read | Read | Read |
| Incidents and status changes | Existing APIs | Denied | Existing APIs | Denied |
| Support and status changes | Existing APIs | Denied | Denied | Existing APIs |
| General announcements | Existing CRUD | Read active only | Denied | Denied |
| Opportunities, information, aggregate dashboard | Existing APIs | Denied | Denied | Denied |
| Future timetable/contact management | All departments | Assigned department only | Denied | Denied |

The aggregate dashboard contains both incident and support records and is therefore Super Admin only. Role-specific dashboard UI is deferred. Legacy `admin` accounts can authenticate and use `/auth/me` but have no resource permissions until explicitly assigned a new role. Missing roles hydrate to this same unprivileged legacy value; no unknown account is promoted.

Authentication preserves bcrypt and signed JWT verification, including existing `admin` tokens. Each request reloads the account; current database role, active flag and department determine access, never JWT role claims. A department administrator loses access immediately when its department becomes inactive. Reassignment changes the scope of existing tokens on their next request. No JWT rotation or password reset is required for migration.

`enforceDepartmentScope` rejects conflicting `departmentId` values in URL parameters, query strings and bodies, and produces a trusted `req.departmentScope` filter. Future resource handlers MUST combine this filter with the resource `_id` in all reads and writes. A resource ID alone is never sufficient. Department ownership is not derived from submitted values. There are no timetable/contact resource endpoints in this phase.

## Models and invariants

- **Department:** required name; unique normalized uppercase code (2–20 characters, starts with a letter, remaining characters letters/digits/hyphen); optional faculty/description; active flag and timestamps. Mongoose equality lookups normalize code case. No institution departments are seeded. Unique code and active/name indexes.
- **Admin:** extends existing fields with four roles and `departmentId`. Department admins require exactly one existing active department; other roles cannot retain a department. Password hashing and JSON redaction remain in place. API creation requires an explicit supported role. Update fields are allowlisted; password/email changes are intentionally outside this minimum management API.
- **AcademicSettings:** fixed string `_id: current` prevents duplicate configurations. Consecutive-year session format `YYYY/YYYY` and `first`/`second` semesters are explicitly supplied; no calendar inference. Tracks updater and timestamps. Unconfigured GET returns `data: null`; the first PATCH must supply both values.
- **ExamTimetable:** unique department/level/session/semester tuple; `draft`, `published`, `unpublished` states; publication and author metadata. Embedded entries have stable IDs for future edits/imports, required course/title/date/time/venue fields and a 1,000-entry ceiling. Dates are validated `YYYY-MM-DD` calendar strings; times are 24-hour `HH:mm`, with end after start. Levels are 2–4 digit positive strings such as `100`. One course code per timetable prevents duplicates after trim/uppercase normalization. Publishing requires entries and publication metadata. Unpublishing may retain publication metadata as history; readers must filter on status.
- **DepartmentContact:** department reference, four specified contact types, official international phone number, office details, author metadata, active flag and `draft`/`approved`/`unpublished` status. Adviser level is required. `findPublic(departmentId)` filters approved active records and projects only public contact fields. No public lookup endpoint is exposed in Phase 1.
- **AdminManagementLock (internal):** a single revision document serializes management transactions across processes. All administrator/department/settings mutations and bootstrap use it. Administrator mutations recheck the caller within the transaction. Concurrent demotions cannot pass an independent count check and remove both remaining Super Admins.

Use the management service for account mutations, and document `save()` validation for future embedded timetable edits. Raw database writes and Mongoose update queries bypass document hooks and the application authorization boundary. Database credentials must remain restricted to trusted operators. There is no administrator deletion API.

## API

All paths below are under `/api/admin`; use `Authorization: Bearer <token>`. Responses use existing `success`/`data` conventions. Validation is 400, missing authentication 401, forbidden 403, missing records 404 and uniqueness/last-admin conflicts 409. Unexpected database failures return a generic 500.

| Method/path | Body or behavior |
| --- | --- |
| GET `/departments` | All departments for Super Admin; own active department for Department Admin |
| POST `/departments` | `name`, `code`, optional `faculty`, `description`, `isActive` |
| PATCH `/departments/:id` | Any subset of creation fields; deactivate with `isActive: false` |
| GET `/administrators` | Administrator records without password hashes |
| POST `/administrators` | `name`, `email`, `password`, `role`, optional `departmentId`, `isActive` |
| PATCH `/administrators/:id` | `name`, `role`, `departmentId`, `isActive`; assign role/department or deactivate |
| GET `/academic-settings` | Current configuration or null |
| PATCH `/academic-settings` | `currentAcademicSession`, `currentSemester` |

Creating or modifying resources above requires Super Admin except the indicated reads. Changing away from department admin clears the old assignment; passing a non-null department for another role is rejected. Deactivating a department preserves its records and administrator assignment for audit/reassignment, but denies that administrator access. Reactivation restores access for active assigned accounts.

Existing `/auth/login`, `/auth/me`, `/incidents`, `/incidents/:id`, `/incidents/:id/status`, `/support`, `/support/:id`, `/support/:id/status`, `/announcements`, `/opportunities`, `/information`, and `/dashboard` retain their handlers with the permission changes above. Department announcement detail reads also filter out inactive records. Existing incident and support status transitions and SMS notification ordering are unchanged.

## Controlled bootstrap and migration

1. Review the exact trusted account to bootstrap. No bootstrap or migration is run automatically at server startup. Back up through your normal operational procedure before applying production account changes.
2. Use a MongoDB replica set (a local replica set for verification; Atlas supports the transaction design). Management writes fail closed on standalone MongoDB. Keep existing environment secrets unchanged.
3. In `server`, set `ADMIN_EMAIL` to the reviewed account and `ADMIN_BOOTSTRAP_CONFIRM=BOOTSTRAP_SUPER_ADMIN` in the operator process, then run `npm run bootstrap-super-admin`. An existing account is explicitly activated/promoted while preserving its password hash. For a new account, also supply `ADMIN_NAME` and `ADMIN_PASSWORD` through a secure environment; the existing minimum 12 characters/maximum 72 UTF-8 bytes rule applies. Avoid putting passwords in shell history. The script refuses if any active Super Admin already exists.
4. Log in using the existing login API. Create actual institution departments through POST `/departments`, then use PATCH `/administrators/:id` to assign each reviewed legacy account an explicit role and, for department admins, a department ID. Disable unused accounts. Neither role names nor department codes are inferred from existing account names.
5. Configure the academic session and semester explicitly. Consider creating a second reviewed Super Admin through the account API. The last active Super Admin cannot be demoted or disabled through supported APIs.
6. Unset bootstrap/password environment variables after use. The old `npm run create-admin` remains compatible but creates only an unprivileged legacy account; use account management for normal provisioning.

Recovery bootstrap is an operator-only action, never an HTTP endpoint. Its explicit confirmation authorizes activation of the selected account only when there is no active Super Admin. Direct database modifications are outside last-admin protections.

## Local verification

From `server`, run `npm test`. Unit/HTTP tests use mocked database queries and SMS SDK behavior. Database tests are opt-in and use disposable databases only:

```sh
TEST_MONGODB_URI='mongodb://127.0.0.1:27017/campustel_test_local?replicaSet=rs0' npm test
```

Start your isolated local replica set first. Never set `TEST_MONGODB_URI` to the live database. Integration tests create separate `campustel_test_*` databases and clean up only these disposable databases. The new Phase 1 integration test additionally rejects non-loopback hosts. The pre-existing integration tests retain their existing test-name safeguards.

For manual checks, point a separate server process at a disposable local database, bootstrap a reviewed test identity, run `npm run dev`, log in, create two departments and the four roles, then verify the permissions table with the returned tokens. Check that changing a department assignment affects the same existing token; deactivating its department returns 403. Verify that duplicate lowercase department codes return 409 and that disabling the only Super Admin returns 409. Existing local origins on port 5173 remain allowed. Bootstrap, server startup and tests were not run against the live Atlas database.

## Deferred scope and limitations

Phase 2/3 work remains unimplemented: full timetable/contact CRUD, spreadsheet imports, management screens, student lookups and new USSD integration for departmental records. Those phases have not been otherwise specified; this change does not invent their scope. Lecture timetables, course information, department announcements, frontend redesign and deployment are excluded.

The current frontend remains unchanged, so restricted roles may see existing pages whose API requests now return 403. Department/contact resource authorization helpers must be applied to future handlers. Direct MongoDB writes are privileged maintenance operations and can bypass application invariants. Management endpoints currently return full account/department lists, appropriate to the minimum foundation; pagination is a future scaling improvement.

## Files created and modified

- `server/config/db.js` — modified.
- `server/tests/startup.database.test.js` — created.
- `README.md` — modified.
- `server/app.js` — modified.
- `server/controllers/adminAnnouncementController.js` — modified.
- `server/middleware/adminAuth.js` — modified.
- `server/models/Admin.js` — modified.
- `server/package.json` — modified.
- `server/routes/adminAnnouncementRoutes.js` — modified.
- `server/routes/adminDashboardRoutes.js` — modified.
- `server/routes/adminIncidentRoutes.js` — modified.
- `server/routes/adminInformationRoutes.js` — modified.
- `server/routes/adminOpportunityRoutes.js` — modified.
- `server/routes/adminSupportRoutes.js` — modified.
- `server/server.js` — modified.
- `server/tests/admin.database.test.js` — modified.
- `server/tests/adminContent.database.test.js` — modified.
- `server/tests/adminStatus.database.test.js` — modified.
- `server/utils/adminApi.js` — modified.
- `server/utils/adminAuth.js` — modified.
- `server/controllers/adminFoundationController.js` — created.
- `server/docs/phase1.md` — created.
- `server/middleware/adminRoles.js` — created.
- `server/models/AcademicSettings.js` — created.
- `server/models/Department.js` — created.
- `server/models/DepartmentContact.js` — created.
- `server/models/ExamTimetable.js` — created.
- `server/models/academicFields.js` — created.
- `server/routes/adminFoundationRoutes.js` — created.
- `server/scripts/bootstrapSuperAdmin.js` — created.
- `server/services/adminManagementService.js` — created.
- `server/tests/phase1.database.test.js` — created.
- `server/tests/phase1.test.js` — created.

No frontend files, secrets, dependency versions, USSD/SMS services, incident/support controllers, or status models were changed. No commits, pushes or deployment were performed.

## Verified test results

Final verification after the startup regression fix: **51 tests passed, 0 failed, 0 skipped** with the full `npm test` suite against a temporary loopback MongoDB **7.0.14 replica set**. The isolated database was stopped after the run. The temporary harness and downloaded binaries are outside the repository under `/private/tmp/campustel-phase1-test`; no test dependency was added to the application.

Coverage includes real unique department/timetable indexes; simultaneous bootstrap attempts; simultaneous Super Admin demotions; last-admin deactivation rejection; password-hash preservation during explicit legacy migration; account and academic-settings APIs; own-department listing and cross-department rejection; existing-token department reassignment; closed-department denial and account deactivation; all four roles; published announcement filtering; CORS; and the existing login, status, content, USSD and mocked SMS suites. Existing integration suites also verified 64 admin HTTP requests, 129 content/API/USSD requests, and 197 USSD requests with simulated SMS success/failure. No real messages were sent.

The baseline before changes was 38 passed / 4 database tests skipped. Final non-database verification was 45 passed / 5 database tests skipped; the subsequent replica-set run executed all 50 successfully. Initial verification setup encountered sandbox local-port restrictions, a package-download timeout, an incompatible MongoDB 8 system-library symbol on this Mac, and a too-short MongoDB 7 startup timeout. These setup issues were resolved for the final run. There are no outstanding failed or unrun automated tests. `git diff --check` also passed.

Startup regression: the actual `server.js` entrypoint exposed a premature `createCollection` call when models were imported after buffering was disabled. `config/db.js` now disables buffering only after the initial connection succeeds, preserving prompt runtime outage responses. The new startup test reproduced the original crash before the fix, then verified real server startup, unique indexes, and the bootstrap CLI after the fix. The complete suite passed 51/51 on the isolated replica set.
