# CampusTel Phase 3.1 corrections

## Emergency and support USSD

The top-level menu is unchanged. Emergency Services is now:

```text
Emergency Services

1. Report an Incident
2. Important Contacts
0. Back
```

Hausa has the same numbering. The existing incident flow, reference, database save and acknowledgement SMS run behind option 1; its inner questions and Back behavior are unchanged. Important Contacts lists Campus Security, Medical Emergency and Other Emergency Contacts. It reads only `CampusContact` records with `domain: security`, `status: published` and `isActive: true`. If none qualify, it says so. Selecting a category with no qualifying record shows a contact-unavailable message. The Student Support menu reuses its existing category options for published, active support contacts; support request submission remains option 6. Legacy `Information` records are retained for history, but their old emergency/support contact categories no longer feed the public contact menus. Create and verify replacement contacts in the new management screens before relying on the public menus. No production records are migrated automatically.

## Contact management and overviews

`CampusContact` stores the security and support domains in one collection, separate from Phase 2 departmental contacts. The category is validated against its domain; name, international phone and location are required. New records are drafts. Publication and active status are independent, and a partial unique index permits at most one active published contact per domain/category. The API is under `/api/admin/security-contacts` for Super Admin and Security Admin, and `/api/admin/support-contacts` for Super Admin and Support Admin. Both have paginated list/search/filter, create, edit, details and publish/unpublish endpoints. The UI also offers activate/deactivate. Department and opposite-domain administrators receive 403 from the API.

Security overview counts real pending, resolved and total IncidentReport records and returns five recent incidents, newest first. Support overview counts real open, closed and total SupportRequest records and returns five recent requests. Recent rows link to the existing detail and list pages. Super Admin can view both overviews through the `view=security|support` overview query, while role-scoped administrators receive only their own collection. Empty, loading and error states are handled in the existing overview component.

## First-login passwords

Accounts created by Super Admin for Department, Security or Support Admin are marked `mustChangePassword: true`. Existing accounts default to false and are not changed automatically. Login and `/auth/me` expose the boolean, never a password. Other protected APIs return 403 with `PASSWORD_CHANGE_REQUIRED` until the account calls `POST /api/admin/auth/change-password`. The form requires the temporary password, a matching confirmation and a new password of 12–72 UTF-8 bytes with upper- and lowercase letters, a number and a symbol. Reusing the temporary password is rejected. The backend compares the old bcrypt hash, writes a new bcrypt hash, clears the flag only on success and increments `tokenVersion`; all earlier JWTs then return 401. The response includes a fresh JWT, which the browser stores before opening the assigned dashboard. Direct dashboard URLs are also redirected to the password-change form. Signing out remains available.

Initial credentials must be provided to the intended administrator through an operator-approved secure channel outside CampusTel. The application does not email or display passwords after creation.

## Sole Super Admin

One partial unique MongoDB index on `Admin.role = super_admin` prevents a second designated account, including concurrent direct writes. The existing management lock transaction also checks before create/promotion. Bootstrap refuses while an active Super Admin exists and may only reactivate the same designated account when inactive. The designated account cannot be demoted or deactivated through normal management. The UI does not offer Super Admin as a role for other accounts.

For a reviewed ownership transfer when the sole Super Admin loses access, first ensure there is another **existing active administrator with a known password and an assigned non-legacy role**. Back up the database through normal operations. From `server`, set `ADMIN_FROM_EMAIL` to the current designated account, `ADMIN_TO_EMAIL` to the reviewed successor and `ADMIN_TRANSFER_CONFIRM=TRANSFER_SUPER_ADMIN`, then run `npm run transfer-super-admin`. The operator-only transaction disables/demotes the former account and promotes the successor atomically; it does not reset either password. Remove those environment variables after use. If multiple Super Admin records already exist from before this release, the new unique index may block startup. Do not auto-demote them: review and reconcile the records with the database operator before starting this release.

## Navigation and timetable access

The existing sidebar is scrollable, uses active link highlighting and includes only links allowed by the role. Super Admin can open both role overviews. The mobile drawer keeps its keyboard focus trap and accessible Logout button. Exam Timetables now has All, Draft and Published quick filters. Draft takes one click, shows a real count from the filtered API response and labels its editor link Open Draft. Advanced search/status filtering, department isolation, publication rules and CSV/XLSX import remain unchanged.

## Local verification

Run `npm test` in `server` against a disposable loopback replica set through `TEST_MONGODB_URI` using a `campustel_test_*` database. Run `npm test` and `npm run build` in `admin`. The Phase 3.1 database case checks role isolation, unpublished/inactive public exclusion, incident/support overview data, first-login flow and token invalidation, concurrent Super Admin creation, bootstrap refusal and controlled transfer. Existing suites cover incident/support SMS, timetables, Phase 3 USSD and administrator authorization. The new browser suite exercises contacts, recent rows, password-change routing, draft tabs and mobile sidebar logout. Automated SMS transport is mocked; no real messages are sent. Use a separate local database and the Africa's Talking sandbox for manual USSD checks; do not point tests at Atlas production.

## Files

Backend: `models/Admin.js`, new `models/CampusContact.js`, `services/adminManagementService.js`, `services/ussdService.js`, `controllers/adminAuthController.js`, `controllers/adminOverviewController.js`, new `controllers/adminCampusContactController.js`, `middleware/adminAuth.js`, `routes/adminAuthRoutes.js`, new `routes/adminCampusContactRoutes.js`, `utils/adminAuth.js`, `app.js`, `server.js`, new `scripts/transferSuperAdmin.js`, `package.json`, and affected tests. Frontend: `App.jsx`, auth context/service, login, new Change Password and Campus Contacts pages, overview, sidebar, permissions, timetable list, content help text, styles and affected tests. No commit, push or deployment is part of this phase.
