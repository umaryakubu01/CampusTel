# CampusTel Phase 2

Phase 2 adds role-specific admin overviews and management screens. It does not change USSD navigation or public data flow.

## Local setup

Install dependencies in `server` and `admin` with `npm install`. Start the API with `npm run dev` in `server` and the React app with `npm run dev` in `admin`. MongoDB and the Phase 1 environment variables are still required. Use the Phase 1 bootstrap/migration procedure in [phase1.md](phase1.md) for administrator roles; this release does not promote legacy accounts automatically.

Super Admin starts at `/dashboard` and can manage departments, administrators, and current academic settings. Department Admin starts at `/department/overview` and can manage timetables and contacts in their assigned department. Security Admin starts at `/security/overview` and uses the incident queue. Support Admin starts at `/support/overview` and uses the support queue. Route checks and API checks both enforce roles. Department Admin requests derive department scope from the authenticated account, including list, read, update, delete, preview, and publication. Cross-department records return 404; an explicit different department filter returns 403.

## API

Authenticated endpoints under `/api/admin`:

| Endpoint | Roles | Purpose |
| --- | --- | --- |
| `GET /overview` | all four | Scoped summary for the current role |
| `GET /dashboard` | Super Admin | Existing dashboard with administration counts |
| `/departments`, `/administrators`, `/academic-settings` | Super Admin | Phase 1 management endpoints surfaced in the UI |
| `GET, POST /timetables`; `GET, PATCH, DELETE /timetables/:id` | Super, Department | Filtered, paginated draft management |
| `PATCH /timetables/:id/publication` | Super, Department | Publish or unpublish a saved timetable |
| `GET /timetables/template?format=csv|xlsx` | Super, Department | Download a six-column template |
| `POST /timetables/import-preview?filename=...` | Super, Department | Validate a raw CSV or XLSX upload without saving it |
| `GET, POST /contacts`; `GET, PATCH, DELETE /contacts/:id` | Super, Department | Filtered, paginated contact management |
| `PATCH /contacts/:id/publication` | Super, Department | Approve or return a contact to draft |

The import preview accepts a raw `application/octet-stream` body up to 1 MB and 500 data rows. The expected columns are course code, course title, exam date (`YYYY-MM-DD`), start time (`HH:mm`), end time (`HH:mm`), and venue. The preview returns row numbers and validation messages. Review the preview, use the entries, save the timetable draft, then publish the saved version. Importing does not publish or write anything automatically. Validation rejects duplicate course codes, invalid dates/times, and overlapping exams in the same venue. A published timetable must be unpublished before editing or deletion.

Contacts require a name, contact type, and official international phone number. Level Advisers also require a level. New contacts remain draft until approved; only approved, active contacts are returned by the public contact query. At most one approved, active assignment may exist for a department, type, and level. An inactive or draft contact is not public.

Incident and support status changes persist even if SMS fails. The response now includes `notification: accepted|failed|not_sent`; a failed notification produces a clear message without claiming delivery. No provider error or secret is returned to the browser.

## Verification

Run `npm test` in `server` for unit and isolated MongoDB integration tests, and `npm test` plus `npm run build` in `admin` for browser tests and production compilation. The database suite uses `TEST_MONGODB_URI` pointing to a disposable loopback database named `campustel_test_*`; it skips database cases if that variable is absent. The Phase 2 integration case tests role overviews, department isolation, CSV/XLSX previews, overlap rejection, publication, contact uniqueness, and public visibility. Never point this suite at a production database.

## Current limits

Phase 2 manages admin-side drafts and publication state. It does not wire examination or contact records into new USSD menus, and it does not add Phase 3 features. Import preview replaces the editor's current entry list only after the administrator confirms it; save persists the replacement.
