# Dashboard 403 regression

## Confirmed cause

A read-only inspection on 11 November 2026 found one account in the configured database. It matches the configured `ADMIN_EMAIL`, has `isActive: true`, retains the legacy `role: admin`, and has no department assignment. No account data was modified and no passwords, tokens or connection details were printed.

The exact failing check is `requireRole('super_admin')` in `server/routes/adminDashboardRoutes.js`. `admin` is accepted for legacy authentication but deliberately grants no Phase 1 resource permissions. `adminAuth` checks the JWT signature/expiry, reloads the account and checks activity before this role check. Invalid/expired JWTs return 401, not this 403. Authorization uses the current database role, not the token's role claim; stale tokens do not retain previous privileges.

The dashboard restriction is correct: its controller returns both incidents and support requests. Opening it to departmental, security or support roles would expose unauthorized records. No backend permission or authentication changes were needed.

Two frontend incompatibilities amplified the expected authorization denial:

1. Login and fallback routes always redirected every account to `/dashboard`, and protected routes/navigation checked authentication only.
2. The API client erased tokens and dispatched the logout event for both 401 and 403, incorrectly labeling every 403 as an inactive account. Session restoration also swallowed 403. This turned a role denial into a logout loop rather than an explanation.

Dashboard effects cancel outstanding fetches when unmounted, including React StrictMode development cleanup. The previous 403-triggered logout could also unmount the dashboard. Cancelled requests alone do not establish a token problem; the authorization denial above is the confirmed failure.

## Focused correction

- Keep the backend's four-role permissions and department isolation unchanged.
- Super Admin opens the existing dashboard; Security Admin opens incidents; Support Admin opens support; Department Admin opens the existing announcements list in read-only mode. No new dashboard or Phase 2 resource management was built.
- Legacy, missing and unknown roles receive an access-denied screen with migration guidance. Direct unauthorized page URLs are blocked before their resource component fetches data. The sidebar lists only authorized existing pages.
- Department announcement readers see announcement text but no create/edit/delete controls. Both form routes and existing backend write endpoints remain restricted.
- Only a 401 clears a session. A 403 displays an access-denied message and retains the token. An inactive account or department reported by `/auth/me` gets a visible denial with retry/sign-out choices; no protected content is displayed. Other session restoration failures retain their retry behavior.
- A dashboard 403 after a role change is also visible without an unintended logout. The backend remains authoritative; frontend guards do not replace it.

## Restore the existing account explicitly

The confirmed existing account requires migration if it is intended to be a Super Admin. The configured database currently has no Super Admin. Review that `ADMIN_EMAIL` in `server/.env` identifies the trusted existing account, then run from the project root:

```sh
cd server
ADMIN_BOOTSTRAP_CONFIRM=BOOTSTRAP_SUPER_ADMIN npm run bootstrap-super-admin
```

This uses the already-configured `ADMIN_EMAIL` and database. To explicitly select a different reviewed existing account, prefix the same command with `ADMIN_EMAIL='the-existing-account-email'`. Do not supply a new password for an existing account: bootstrap preserves its hash. The operation is deliberately not performed by this fix.

The bootstrap command refuses when an active Super Admin exists. In that case, sign in as that Super Admin and use `PATCH /api/admin/administrators/:id` to assign the intended role. For a Department Admin, provide both `role: department_admin` and a valid active `departmentId`; do not assign Super Admin merely to make the dashboard load.

After migration, click **Refresh permissions** on the access-denied screen, or sign out and back in. Existing JWTs are revalidated against the current database role; resetting the password or JWT secret is unnecessary. Restart the frontend dev server if it has not picked up source changes.

## Files changed for this regression

- `admin/src/services/api.js`
- `admin/src/context/AuthContext.jsx`
- `admin/src/App.jsx`
- `admin/src/pages/Login/Login.jsx`
- `admin/src/pages/Dashboard/Dashboard.jsx`
- `admin/src/components/layout/Sidebar.jsx`
- `admin/src/components/content/ContentList.jsx`
- `admin/src/routes/permissions.js` (new)
- `admin/src/routes/RoleRoute.jsx` (new)
- `admin/src/components/common/AccessDenied.jsx` (new)
- `admin/tests/dashboard.spec.js`
- `admin/tests/management.spec.js`
- `admin/tests/content.spec.js`
- `admin/tests/roles.spec.js` (new)
- `server/tests/roleLogin.database.test.js` (new)
- `server/docs/dashboard-403-fix.md` (new)

Existing all-resource browser fixtures now explicitly use `super_admin`, matching their required permissions. No existing account was automatically promoted, and no passwords, USSD menus, backend access rules or production data were changed. No commit, push or deployment was performed.

## Verification results

- Backend: **52 passed, 0 failed, 0 skipped**, using the isolated loopback MongoDB 7 replica set. Includes the new login/role regression and all existing USSD/SMS tests. SMS transport is mocked; no messages were sent.
- Frontend full Playwright suite: **43 passed, 0 failed, 1 skipped**. The opt-in `live.spec.js` test was skipped because no live Super Admin credentials were supplied; the existing configured account was intentionally not migrated for testing.
- Final additional migration-refresh browser test: **1 passed**. This brings the distinct passing browser tests to **44**. It was added after the full suite started and was run separately against the final code.
- Frontend production build: passed (`npm run build`). This generated local build artifacts only; nothing was deployed.
- `git diff --check`: passed.

The only remaining manual action is assigning the existing account its intended role through bootstrap or authorized account management. A fresh login is not sufficient to grant privileges to a legacy account, and the fix intentionally does not bypass that migration.
