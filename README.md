# CampusTel

CampusTel is a campus information and student support USSD project. Eventually,
students can dial a code from any phone without internet. The Express endpoint
also accepts the Africa's Talking sandbox request format. Use your existing
sandbox code and ngrok callback; `*384*123#` below is an example only.

Step 1 includes English menus, campus updates, academic information, emergency
menus, incident confirmation, student support, opportunities, help, and basic
Hausa navigation. No frontend is needed.

Phase 2 adds MongoDB storage for incidents, support requests, announcements and
opportunities. Seeded content is clearly labelled demo data, not live university
records. Phase 3.5 loads academic information, contacts and help from MongoDB.
Phase 3 adds Africa’s Talking SMS. Phase 4A adds admin authentication and
read-only APIs. Phase 4B adds the React login and dashboard frontend.

## Run it

Install Node.js with npm if you do not already have them. In a terminal:

```sh
cd /Users/macbookair/Desktop/CampusTel/server
npm install
```

The local `.env` contains `PORT=5000` and is ignored by Git. If you cloned the
project and do not have that file, create it with `cp .env.example .env`.
Configure `MONGODB_URI` and run `npm run seed` as described under Phase 2 below
before starting the server. MongoDB must connect before Express starts.

```sh
npm run dev
```

You should see `CampusTel server running on http://localhost:5000`.
Keep that terminal running. Nodemon restarts when you save JavaScript changes.
Press **Ctrl+C** to stop it. Run `npm run dev` again to restart it (restart after
changing `.env`). Use `npm start` to run without automatic restarts.

## Test it locally

Open `http://localhost:5000` in a browser, or use a second terminal:

```sh
curl http://localhost:5000
```

Expected result:

```json
{"success":true,"message":"CampusTel API is running"}
```

Send a USSD request:

```sh
curl -X POST http://localhost:5000/api/ussd \
  -H 'Content-Type: application/json' \
  -d '{"sessionId":"123456","phoneNumber":"+2348000000000","serviceCode":"*384*123#","text":""}'
```

The response is plain text. `CON` means another answer is needed; `END` means
the session is finished. Change `text` in the request to try each screen:

| text | Screen |
| --- | --- |
| `""` | Start CampusTel / choose language |
| `1` | English |
| `1*1` | Campus Updates |
| `1*1*1` | Academic Notices |
| `1*1*1*1` | Send Academic Notice by SMS |
| `1*2` | Academic Information |
| `1*2*1` | Latest active exam timetable |
| `1*2*1*1` | Full timetable SMS, when long |
| `1*3` | Emergency Services |
| `1*3*3` | Report Incident |
| `1*3*3*1` | Theft → choose location |
| `1*3*3*1*1` | Theft → choose hostel type |
| `1*3*3*1*1*1` | Male Hostel → choose block |
| `1*3*3*1*1*1*1` | Male Hostel - Block A → confirm |
| `1*3*3*1*1*1*1*1` | Save incident and attempt confirmation SMS |
| `1*3*3*1*1*1*1*2` | Cancel incident |
| `1*3*3*2*3` | Harassment at Library → confirm |
| `1*4` | Student Support |
| `1*4*6` | Choose support topic |
| `1*4*6*1` | Save support request in MongoDB |
| `1*5` | Opportunities |
| `1*5*1` | Demo scholarship |
| `1*6` | Help |
| `1*6*3` | Change Language |
| `1*6*3*2` | Hausa after changing language |
| `2` | Hausa |
| `2*1` | Hausa Campus Updates menu |
| `9` | Invalid option |

Always send the full selection history, separated by `*`. No session data is
stored. `phoneNumber` is now saved with reports and support requests;
`sessionId` and `serviceCode` are accepted but not stored. A missing `text` starts the menu; a non-string value is an invalid option.

For Postman, choose **POST**, enter `http://localhost:5000/api/ussd`, select
**Body → raw → JSON**, and paste the JSON from the curl command.

URL-encoded bodies also work:

```sh
curl -X POST http://localhost:5000/api/ussd \
  --data-urlencode 'sessionId=123456' \
  --data-urlencode 'phoneNumber=+2348000000000' \
  --data-urlencode 'serviceCode=*384*123#' \
  --data-urlencode 'text=1*3*3*1*1'
```

### Back

Enter `0` from any continuing screen after choosing a language to go back one
level. For example, `1*2*0` returns to the English menu, and `1*2*0*5` opens
Opportunities. Academic Notices also offers `2. Back`: `1*1*1*2` returns to
Campus Updates. Back cannot reopen an ended session. The service replays input
history to support navigation without a database or session management.

## Where to edit

- `server/server.js`: starts the server and reads the port.
- `server/app.js`: Express middleware, health endpoint and route registration.
- `server/routes/ussdRoutes.js`: connects POST requests to the controller.
- `server/controllers/ussdController.js`: reads the body and returns plain text.
- `server/services/ussdService.js`: **main menu logic and menu text**. Edit the
  `screens` object for ordinary screens. To add an option, update its parent
  menu and add its selection path. Incident labels are in `incidentTypes` and
  `locations`; incident screens are in `getIncidentResponse`.
- `server/utils/ussdResponse.js`: small helpers that add `CON` or `END`.

## Common errors

- **EMFILE: too many open files, watch**: nodemon hit the environment's file
  watcher limit. Try `npm run dev -- --legacy-watch` to use polling, or use
  `npm start` and restart manually after edits.
- **Cannot find package 'express'** (or dotenv/cors): the import in `app.js` or
  `server.js` cannot find an installed dependency. Run `npm install` in `server`.
- **ENOENT … package.json**: npm was run in the wrong folder. Run `cd server`
  from the project root, then retry.
- **EADDRINUSE … 5000**: another process already uses the port that `server.js`
  is trying to open. Stop your other server with Ctrl+C, or change `.env` to
  `PORT=5001`, restart, and use that port in your requests.
- **Connection refused**: the server is stopped or the URL has the wrong port.
  Run `npm run dev` and check its startup message.
- **Cannot GET /api/ussd**: a browser address bar sends GET. This route needs a
  POST request; use curl or Postman as shown above.
- **400 / JSON syntax error**: `express.json()` in `app.js` could not read the
  request body. Use double quotes for JSON keys and strings, remove trailing
  commas, and send `Content-Type: application/json`.

## Step 1 checks (historical)

The app was started with `npm run dev` and passed 253 service checks, the health
endpoint, 154 JSON POST cases, a URL-encoded POST and a missing-text POST. These
covered the advertised menu branches, all 25 incident type/location pairs,
submit/cancel, support topics, Hausa options, Back, Change Language and invalid
inputs. These were local development checks, not a connection to a USSD provider.



## Phase 2 — MongoDB and real storage

`server/config/db.js` connects Mongoose to MongoDB before the server listens.
The connection has a short timeout so a failed request can receive a USSD error
rather than wait indefinitely. The controller catches failures, logs a redacted
error in the terminal, and sends a plain `END` response to the student.

The four schemas are in `server/models/`: `Announcement.js`, `Opportunity.js`,
`IncidentReport.js`, and `SupportRequest.js`. They add `createdAt` and `updatedAt`
automatically. Incident status starts as `pending`; support status starts as
`open`. Only the phone number and the chosen report/request fields are stored.

`server/utils/referenceGenerator.js` makes references such as `CT-A7B2C9D3E1`
and `SUP-F3A8C1D9B2`. Unique indexes prevent duplicate references, and the service
retries a rare random collision. A reference is shown only after MongoDB saves
successfully. Repeated separate submissions create separate records; provider
retry/session deduplication is not implemented in this phase.

### Set up Atlas

1. In MongoDB Atlas, select your project and cluster. Create a **database user**
   with read/write access to your CampusTel database (this is different from your
   Atlas website login).
2. In **Network Access**, allow the current public IP address of the computer
   running this server.
3. Choose **Connect → Drivers → Node.js** and copy the connection string. Supply
   your database username/password and use `campustel` as the database name.
   Encode special characters in the username/password as Atlas instructs.
4. Add it locally to `server/.env`. Do not commit it or paste the password into
   screenshots, logs or chat.

```dotenv
PORT=5000
MONGODB_URI=mongodb+srv://YOUR_USER:YOUR_PASSWORD@YOUR_CLUSTER/campustel?retryWrites=true&w=majority
```

Use the actual host/options from Atlas, not the example placeholders above.
See the [official Atlas connection guide](https://www.mongodb.com/docs/atlas/driver-connection/)
and [Mongoose connection guide](https://mongoosejs.com/docs/connections.html).

From the server folder:

```sh
npm install
npm run seed
npm run dev
```

Startup should print `MongoDB connected successfully` followed by the CampusTel
server URL. If connection fails, the server does not start. The `.env.example`
file contains a placeholder, never a real credential.

### Seed and edit content

`server/scripts/seed.js` inserts five demo announcements and five opportunities.
It uses fixed demo IDs and `$setOnInsert`: running it again preserves existing
records and does not duplicate or overwrite them. It never clears collections,
incident reports or support requests. To change a seeded record, edit it in
Atlas; changing the seed text does not overwrite a record already inserted.

Campus Updates loads the latest active announcement for `academic`, `exam`,
`registration`, `event`, or `general`. Opportunities loads the latest active
`scholarship`, `internship`, `tech`, `competition`, or `training` record. Latest
means greatest `createdAt`; `_id` breaks ties. Set `isActive` to false to hide a
record. Deadline dates are displayed in UTC, for example `30 September`.
Expiration is not automatic; deactivate an opportunity when it should disappear.

Academic Notices now sends SMS through its existing SMS option and keeps Back. Opportunities
now offers `1. More Details` (the stored description) and `2. Back`, as well as
`0` to go back. Long database text is shortened for the USSD screen. Every other
Step 1 menu path remains in place.

### Test and check saved records

Use the curl requests above, including the phone number. Start with `text: ""`
then test all Campus Updates paths from `1*1*1` to `1*1*5` and all Opportunities
paths from `1*5*1` to `1*5*5`. Append `*1` to an opportunity for details or `*2`
to return to Opportunities.

For an incident at Library, send `1*3*3`, `1*3*3*1`, `1*3*3*1*3`, then
`1*3*3*1*3*1`. Only the final Submit saves a report. Cancel (`1*3*3*1*3*2`)
does not save anything. To create a support request, send `1*4*6`, then
`1*4*6*2` for School Portal. The final responses contain generated references
and do not promise an SMS.

In Atlas, open your cluster's **Browse Collections / Data Explorer**, select
`campustel`, and open `incidentreports` or `supportrequests`. Search using the
reference returned by your own request:

```json
{"reference": "CT-YOUR_REFERENCE"}
```

For support, use `{"ticket": "SUP-YOUR_TICKET"}`. Check the phone number, chosen
type/location or topic, status, and timestamp. The other collections are
`announcements` and `opportunities`.

### Automated checks

```sh
npm test
```

This runs menu, validation, reference and redaction tests without needing Atlas.
The database integration test is skipped unless `TEST_MONGODB_URI` is supplied.
To run it, use a **separate disposable database** whose name begins with
`campustel_test_`; the integration test deletes that test database afterwards.
Never supply your application database. Example with a local test server:

```sh
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/campustel_test_local npm test
```

The database test checks empty categories, repeatable seeds, active/latest
filtering, actual incident/support records, unique references, JSON and
URL-encoded bodies, navigation, and the friendly response when MongoDB fails.

### Test the existing Africa's Talking sandbox

After local requests and Atlas record checks pass, keep your existing ngrok
setup pointing at the same Express port and your existing callback ending in
`/api/ussd`. Do not create a new channel. In the sandbox simulator, use your
existing phone/code, choose English → Emergency Services → Report Incident,
choose a type and location, and submit. Find that exact returned reference in
Atlas. Repeat with Student Support. This simulator check must be completed with
your existing sandbox account; a local form POST alone does not verify it.

### Phase 2 verification status

All seven automated test groups passed using a real temporary local MongoDB
7.0.14 server. The integration test verified 118 HTTP requests, 25 saved
incidents, five saved support requests, seed reruns, latest/active filtering,
unique indexes and database failure responses. Test records were removed from
the disposable database. Atlas and the existing Africa's Talking simulator
still need their end-to-end check once `MONGODB_URI` is configured.

### Phase 2 errors to recognize

- `MONGODB_URI is missing`: `config/db.js` found no connection string. Add it to
  `.env` and restart from the server folder.
- `Authentication failed`: check the Atlas database user's name/password and
  encoding of special characters. Your Atlas website password is different.
- `ENOTFOUND` or `querySrv`: DNS could not resolve the cluster host. Check the
  copied hostname and your internet connection.
- `Server selection timed out`: MongoDB could not be reached. Check Atlas
  Network Access, whether the cluster is running, and your network/firewall.
- `E11000`: a unique reference already exists. The service retries a generated
  reference collision; do not manually reuse existing references.
- `temporarily unavailable` on USSD: inspect the server terminal for the actual
  redacted error. Database details are not sent to the student.

## Phase 3 — Africa’s Talking SMS

The official `africastalking` SDK is used by `server/services/smsService.js`.
It initializes lazily, so missing SMS credentials cannot prevent startup.
Add these settings to your local `server/.env` and restart the server:

```dotenv
AT_USERNAME=sandbox
AT_API_KEY=
AT_SMS_SENDER_ID=
```

In your **existing** [Africa’s Talking sandbox dashboard](https://account.africastalking.com/apps/sandbox),
open Settings → API Key and generate/copy the sandbox API key into
`AT_API_KEY` locally. Keep `AT_USERNAME=sandbox` for sandbox testing; it is
also the default if omitted. A live account needs its own application username
and key. Leave `AT_SMS_SENDER_ID` blank for the default sender, or supply a
sender/shortcode configured for that same account. Do not use an invented ID.

Never commit `.env`, paste API keys into chat, or log SDK response/error objects
that may contain credentials. `server/.gitignore` already excludes `.env`;
`.env.example` contains only empty credential placeholders.

### Actions that send SMS

- Incident **Submit**: after MongoDB saves, send the generated CT reference,
  Pending status, and follow-up reminder. No incident type or location is sent.
- Support topic selection: after MongoDB saves, send the generated SUP ticket,
  Open status, and follow-up reminder.
- Academic Notices: the existing `1. Send details by SMS` sends the full title
  and message. `2. Back` and `0` still return to Campus Updates.
- Other announcement categories: offer `1. Send details by SMS / 0. Back`
  only when the title or message would be truncated. Short announcements keep
  their existing END screen. Announcement SMS includes the full stored message;
  long announcements may use multiple SMS parts.
- Opportunities: keep `1. More Details / 2. Back`. When the details would be
  truncated, that detail screen offers `1. Send details by SMS / 0. Back`.
  Short details keep their existing END screen. SMS includes title (up to
  60 characters), deadline with year, and description (up to 160 characters).
  The complete SMS is under 280 characters; encoding may require multiple parts.

Viewing menus, cancelling, or using Back never sends SMS. The replay guard
prevents sends from historical terminal selections. As before, repeated separate
submission requests are not deduplicated.

Phone numbers already in international format, including the simulator’s
`+234...` or `+254...` number, are passed unchanged. A Nigerian local mobile
number such as `08012345678` becomes `+2348012345678` **only for SMS**; the
stored phone number stays unchanged. Other ambiguous formats are rejected for
SMS rather than guessed.

### Failure handling

SMS failures are logged as `SMS sending failed: ...`, with configured secrets
redacted. Incident/support records and their successful USSD references remain
intact. Provider acceptance is logged as `SMS sent successfully to +... (accepted
by Africa's Talking)`; acceptance alone does not prove delivery.

The service waits at most three seconds for SMS. A timeout means delivery is
unknown: the SDK request can still finish afterwards. There is no automatic retry,
persistent SMS queue, or delivery-receipt tracking. A restart can interrupt an
outstanding send. Explicit details requests show a truthful failure/unknown
message if the provider has not confirmed acceptance.

### Sandbox testing

Use the existing sandbox account, USSD code and ngrok callback. Sandbox SMS
appears in the simulator, **not on a physical handset**. Open the
[simulator](https://simulator.africastalking.com:1517/) with the exact international
phone number you use for USSD; check its SMS inbox and the dashboard SMS logs.

1. Submit Theft → Hostel → Male Hostel → Block A:
   `1*3*3*1*1*1*1*1`. Check the returned CT reference in MongoDB and SMS.
2. Submit School Portal support: `1*4*6*2`. Check the SUP ticket in MongoDB
   and the simulator inbox.
3. Locally replace the SMS key with an invalid test value and restart. Repeat
   steps 1–2: MongoDB and USSD must still succeed while the terminal logs the
   provider error. Restore the real sandbox key locally and restart afterwards.
4. Academic Notice → Send details: `1*1*1*1`. Check the complete update in SMS.
5. For an opportunity with a description longer than 105 characters, choose
   More Details → Send details: `1*5*1*1*1` for Scholarships. Short seeded
   opportunities deliberately have no SMS option.

Official references:
[Africa’s Talking Node SDK](https://github.com/AfricasTalkingLtd/africastalking-node.js),
[sandbox setup and simulator delivery](https://help.africastalking.com/en/articles/1170660-how-do-i-get-started-on-the-africa-s-talking-sandbox).

### Automated SMS checks

`npm test` tests SDK request construction using a replaced HTTP adapter,
successful/rejected SMS, missing credentials, recipient errors, secret redaction,
timeouts, confirmation privacy, phone normalization, explicit content sends and
history replay. These tests do not send real SMS.

The optional `TEST_MONGODB_URI` integration test still uses a disposable
database and simulates the SMS transport. It verifies real incident/support
persistence and reference generation even when SMS rejects credentials.
Actual sandbox receipt requires your local sandbox credentials and simulator
inbox check; mocked acceptance is not proof of delivery.

## Phase 3.5 — Information and completed navigation

`server/models/Information.js` stores category, title, content, isActive and
timestamps. Each information page selects the latest active record, ordered by
createdAt and then _id. Missing records show a friendly unavailable response.

Run `npm run seed` from `server` to add 12 clearly labelled sample categories:
exam_timetable, academic_calendar, registration_guide, department_information,
security_contact, medical_contact, portal_help, payment_help, hostel_information,
student_affairs, about_campustel and how_it_works. Reruns preserve records and
skip information categories already configured, including inactive records.
The schema also accepts important_contacts; that menu uses individual contact
categories rather than a combined seed record.

Sample contact numbers are not live emergency numbers. Replace sample content
with verified university information in MongoDB before using it operationally.
Do not remove demo labels until the information has been verified.

Academic Information now loads timetable/calendar/registration/department
records directly. Important Contacts (`1*2*5`) and Emergency Contacts
(`1*3*4`) have individual contact choices. Student Support options 1–5 load
information; option 6 retains the existing submission flow.

Help → Contact Support (`1*6*2`) offers:
1. Submit Support Request — reuses the existing topic/save/SMS handler.
2. View Support Contact — loads portal_help.

All new information screens have `0. Back`. Information longer than 140
characters (title and content combined, whitespace normalized) shows a summary
and `1. Send full details by SMS`. That action sends the complete stored title
and content using the existing SMS service; long messages may span SMS parts.
Short information remains open for Back. Missing information and completed
SMS/submission actions end the session.

Hausa has basic translated menus, Back, Change Language and unavailable-content
responses. It shares the English routes and data; stored content, detailed
incident screens and submission confirmations retain their original language.
This is basic navigation support, not a complete Hausa translation.

`npm test` includes information routing, validation, full SMS, failure handling,
deep Back paths, the Help support link and Hausa navigation. The optional
disposable MongoDB test also verifies all 12 seeded categories, latest-active
selection, seed reruns and existing incident/support/SMS behavior.

Phase 3.5 only; the admin dashboard and authentication remain outside this work.

## Phase 4A — Admin authentication and read-only API

This phase adds backend authentication and protected reads. The React dashboard
and content create/edit/delete endpoints are not included.

### Configure and create an admin

Add these values locally to `server/.env`:

```dotenv
JWT_SECRET=
JWT_EXPIRES_IN=8h
ADMIN_NAME=
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

Use a randomly generated JWT secret of at least 32 bytes; never reuse an API key.
JWT_EXPIRES_IN uses a positive integer followed by s, m, h or d (default: 8h).
Admin passwords must contain at least 12 characters, cannot be all spaces, and
must fit within bcrypt's 72-byte UTF-8 limit. Use a unique generated password.
Never commit .env or put real credentials in requests saved to source control.

From `server`:

```sh
npm install
npm run create-admin
npm run dev
```

The creation script reads ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD, normalizes
the email and creates the account using the Admin model's bcrypt hook (12 rounds).
It never prints the password. If the email already exists, it leaves the account
unchanged. It does not reset passwords or reactivate accounts. Remove the
ADMIN_PASSWORD bootstrap value from .env after successful creation; normal
server operation needs only the JWT settings.

No public registration endpoint exists. Password changes through future code
must use the model's document save hook, not raw query updates. Unrelated
document saves preserve the existing hash.

Missing/short JWT_SECRET or invalid JWT_EXPIRES_IN disables admin authentication
with 503; it does not prevent existing USSD from running.

### Login and current admin

Send `POST /api/admin/auth/login` with JSON:

```json
{
  "email": "admin@example.edu",
  "password": "YOUR_LOCAL_ADMIN_PASSWORD"
}
```

Successful response:

```json
{
  "success": true,
  "token": "JWT_TOKEN",
  "admin": {
    "id": "MONGODB_ADMIN_ID",
    "name": "Admin Name",
    "email": "admin@example.edu",
    "role": "admin"
  }
}
```

Use the returned token on protected requests:

```http
Authorization: Bearer JWT_TOKEN
```

`GET /api/admin/auth/me` returns the same admin identity without a token or
password. Login updates lastLogin. Password hashes are excluded from normal
Admin queries and never included in API responses.

JWTs use HS256, a fixed issuer/audience, expiry and only adminId/role plus
standard token claims. Every protected request checks that the account still
exists and is active. A deactivated account is rejected even with an unexpired
token. There are no refresh tokens or server-side logout sessions.

Status codes: 400 for invalid input, 401 for invalid credentials or missing,
invalid or expired tokens, 403 for an inactive account, 404 for missing records,
429 for login throttling, and 500/503 for service/configuration failures.
Unknown email and wrong password return the same authentication error.
Inactive status is disclosed only after the correct password is checked.
Use HTTPS when sending passwords and tokens outside local development.

Login is limited to 10 attempts per source IP per 15 minutes in this server
process, including successful attempts. This small V1 limiter resets on restart
and is not shared across processes. Proxy users may share a limit: Express's
trust-proxy setting is deliberately unchanged, so arbitrary X-Forwarded-For
headers cannot bypass throttling. Configure a trusted proxy deliberately when
deploying behind one; do not enable trust for all proxies.

### Protected read APIs

| Method | Path | Query parameters |
| --- | --- | --- |
| GET | /api/admin/dashboard | None |
| GET | /api/admin/incidents | status, type, search, page, limit |
| GET | /api/admin/incidents/:id | None |
| GET | /api/admin/support | status, topic, search, page, limit |
| GET | /api/admin/support/:id | None |
| GET | /api/admin/announcements | category, isActive, search, page, limit |
| GET | /api/admin/opportunities | type, isActive, search, page, limit |
| GET | /api/admin/information | category, isActive, search, page, limit |

All require Bearer authentication. Content routes have no write methods.

Lists return `{ success, data, pagination: { page, limit, total, pages } }`.
Default page is 1, default limit is 20 and maximum limit is 100; page is capped
at 100000. Results are ordered newest first by createdAt and then _id.
Search is case-insensitive literal text (maximum 100 characters), not executable
regex. Status/type/topic/category filters use the existing model enums.
Use `isActive=true` or `isActive=false` for content.

Example: `/api/admin/incidents?status=pending&type=Theft&page=1&limit=10`.

Dashboard returns incident counts (total/pending/reviewing/resolved), support
counts (total/open/inProgress/closed), active announcement/opportunity counts,
and the five newest incidents and support requests. The support query status
uses the stored value `in_progress`; the dashboard count key is `inProgress`.

### Admin tests

`npm test` includes admin input validation, password comparison, response
privacy, JWT verification/expiry, deactivation, query validation, regex escaping
and login throttling, alongside the existing USSD/SMS tests.

The optional TEST_MONGODB_URI tests also execute create-admin twice, verify
actual persisted bcrypt hashes, lastLogin, protected HTTP routes, dashboard
counts, search, pagination and absent write endpoints. They use disposable
campustel_test_* databases and remove them afterwards. Admin integration tests
use a separate test database so they can run alongside the USSD database tests.
No application admin is created by the automated tests.

References: [bcryptjs](https://github.com/dcodeIO/bcrypt.js) and
[jsonwebtoken](https://github.com/auth0/node-jsonwebtoken).

## CampusTel Admin Dashboard — Phase 4B

The React/Vite frontend is in `admin/`. It uses React Router, native fetch,
plain CSS and Lucide icons. Only sign-in and the dashboard are implemented.

Development requires two terminals:

```sh
# Terminal 1
cd server
npm run dev
```

```sh
# Terminal 2
cd admin
npm install
npm run dev
```

Frontend: http://localhost:5173  
Backend: http://localhost:5000

An admin account must already exist. Follow Phase 4A above and run
`npm run create-admin` from `server` before signing in.

The only frontend environment value is:

```dotenv
VITE_API_BASE_URL=http://localhost:5000
```

It is documented in `admin/.env.example`; the local `admin/.env` is ignored.
Restart Vite after changing it. Never copy server credentials into frontend
environment files: VITE-prefixed values are public build-time configuration.

Routes: `/` redirects according to authentication; `/login` signs in;
`/dashboard` is protected. Successful login stores only the returned JWT under
`campustel_admin_token` in localStorage. Refresh checks `/api/admin/auth/me`.
Invalid/expired tokens and inactive accounts clear the session. Logout also
clears it, including other tabs. Temporary connection errors during session
restoration offer Retry without discarding the token.

The dashboard reads real counts and recent rows from `/api/admin/dashboard`.
Tables show dates in Africa/Lagos time. Loading, empty and retryable error
states are implemented; the application includes no sample dashboard data.
Browser tests use isolated fixtures to exercise those states.

The design follows the approved image attached to the project request:
navy branding/sidebar, indigo active navigation, softly coloured cards and
bordered tables. The desktop sidebar is 240px; tablet has a narrower sidebar,
2x2 cards where needed and stacked tables. Mobile uses a keyboard-accessible
drawer and scrollable tables. Notification imagery is decorative. Later-phase
navigation is visibly disabled; no fake pages, filters or View All links exist.

To add the approved campus photograph, place it at
`admin/src/assets/images/campus-login.jpg` and restart/rebuild Vite. It appears
under a navy overlay. Until then, CSS provides a subtle architectural
placeholder without fetching an image. No external images or fonts are required.

Build and preview:

```sh
cd admin
npm run build
npm run preview
```

Production hosting must serve `index.html` for browser routes such as
`/dashboard` and `/login`, and use the correct API URL at build time.

Browser checks:

```sh
cd admin
npm test
```

Playwright is a development-only dependency. Tests currently use locally
installed Google Chrome (`channel: 'chrome'`); install Chrome if unavailable.
Screenshots of fixture data are written to ignored `admin/test-results/`.
An opt-in live test can use CAMPUS_LIVE=1 with CAMPUS_TEST_ADMIN_EMAIL,
CAMPUS_TEST_ADMIN_PASSWORD and optional CAMPUS_TEST_API_URL supplied only to
the Node test process. Do not place those values in frontend .env files or
commit credentials. The live check logs in and updates lastLogin but creates
no records. Browser traces are disabled to avoid recording credentials/tokens.

The backend already permits the development origin; its CORS configuration,
USSD/SMS logic and models are unchanged. JWT storage in localStorage is the
requested hackathon approach; no passwords or backend secrets are stored there.

Phase 4C remains responsible for incident/support pages and status management.
Content management is also outside Phase 4B.

## Phase 4C — Incident and support management

The existing dashboard design now includes protected incident/support lists
and details. The sidebar enables Incidents and Support Requests; dashboard
View all links open those lists. Announcement, opportunity and information
management remain disabled until Phase 4D.

Frontend routes:

- `/incidents` and `/incidents/:id`
- `/support` and `/support/:id`

Search runs when Search is submitted. Status and type/topic filters use the
existing backend query parameters. Lists request 10 records per page and use
server pagination metadata; filters/page remain in the URL and are preserved
when returning from a detail page. Mobile tables scroll horizontally, while
details and status forms stack.

New protected endpoints:

```http
PATCH /api/admin/incidents/:id/status
PATCH /api/admin/support/:id/status
Authorization: Bearer JWT_TOKEN
Content-Type: application/json
```

Example incident body:

```json
{
  "status": "reviewing",
  "note": "Campus security has started reviewing this report."
}
```

Incident statuses: `pending`, `reviewing`, `resolved`.  
Support statuses: `open`, `in_progress`, `closed`.

The backend strictly validates status and optional note (text, at most 1,000
characters). Malformed or missing record IDs return 404; invalid inputs return
400. Authentication/inactive-account checks are unchanged.

Both models add `adminNote` (default empty string) and `statusHistory` (an array
of status, note and changedAt). Existing timestamps remain in place. No migration
is required, and older records without these fields display an empty note/history.
History records changes from this phase onward, not reconstructed past events.

Notes are saved with status changes. A supplied empty note clears adminNote;
omitting note preserves it. The new history entry records the note supplied
for that transition, or an empty string if omitted.

Setting the current status again returns success with `changed: false` and
`Status unchanged. No changes made.` It does not edit the note, timestamp or
history and does not send SMS. The form disables Update Status until a different
status is selected. Concurrent changes return 409 if the stored status changed
after it was read; refresh the record and try again.

A successful changed response is:
`{ success: true, changed: true, data: UPDATED_RECORD, message: "Status updated successfully." }`.
The frontend immediately updates its badge, saved note, dates and history from
that saved record. It disables the form during saving and offers readable
errors, 404 states and retry/refresh actions.

### Status SMS

After MongoDB saves, the existing SMS service attempts a short notification
when an incident changes to reviewing or resolved, or support changes to
in_progress or closed. The message includes only its CT reference/SUP ticket
and status wording. It never includes incident type, location or admin notes.

Returning to pending/open does not send a notification. Repeating a status
does not resend. SMS failure is logged by the existing service, does not roll
back the record, and does not turn the admin update into a failure. The API
does not claim confirmed SMS delivery or expose provider errors.

### Phase 4C verification

`cd server && npm test` includes status validation, note/history saves,
unchanged-status handling, SMS privacy/failure handling and concurrent updates.
The opt-in TEST_MONGODB_URI suites test protected PATCH routes with actual
MongoDB persistence and simulated SMS in disposable databases.

`cd admin && npm test` includes list/search/filter/pagination, detail forms,
successful updates, loading/disabled submission, not-found/errors, mobile
layouts and all previous dashboard/authentication checks. Fixtures are only
in browser tests; application pages use real API data.

No real student notification is sent by these automated tests. No announcement,
opportunity or information CRUD, admin management, settings or reports were added.

## Phase 4D — Campus Content Management

The admin dashboard now manages Announcements, Opportunities and Campus
Information. Administrators can search, filter, paginate, create, edit,
activate/deactivate and permanently delete content. Delete always requires a
confirmation in the UI. All six main sidebar links are functional.

These pages write to the **existing Announcement, Opportunity and Information
MongoDB collections** used by USSD. There is no copied content store and no
hardcoded content in the production frontend. USSD queries already filter
`isActive: true`; they were preserved. Changes appear on the next USSD request.

### Protected API and frontend routes

For each resource `announcements`, `opportunities`, and `information`:

| Method | API route | Behavior |
| --- | --- | --- |
| GET | `/api/admin/RESOURCE` | Existing search, filters and server pagination |
| POST | `/api/admin/RESOURCE` | Create content, return 201 |
| GET | `/api/admin/RESOURCE/:id` | Load one record |
| PATCH | `/api/admin/RESOURCE/:id` | Update supplied allowed fields |
| DELETE | `/api/admin/RESOURCE/:id` | Permanently delete a record |

All methods require the existing admin JWT and active-account check. Missing or
malformed IDs return 404. Invalid fields return 400. Active Information category
conflicts return 409. Internal errors are never shown to the frontend.

Each resource has protected frontend routes `/RESOURCE`, `/RESOURCE/new`, and
`/RESOURCE/:id/edit`. Lists request 10 records per page; search runs on submit.
Search, category/type, active status and page are stored in the URL. Returning
from a form preserves the list filters. Forms show validation, saving state and
success/error feedback. Mobile lists scroll horizontally, forms stack, and the
confirmation dialog traps focus and supports Cancel/Escape before deletion.

### Fields and categories

Announcements: `title` (up to 100 characters), `category`, `message` (up to 1000),
`isActive`. Categories: `academic`, `exam`, `registration`, `event`, `general`.

Opportunities: `title` (100), `type`, `description` (1000), `deadline`, `isActive`.
Types: `scholarship`, `internship`, `tech`, `competition`, `training`.
The existing model requires a deadline, so creation still requires one. The API
accepts a valid `YYYY-MM-DD` date or UTC ISO timestamp and stores a MongoDB Date.
Invalid dates, including calendar rollover, are rejected. Expired deadlines are
marked in the list, but expiration never deletes or deactivates content.

Information: `title` (100), `category`, `content` (3000), `isActive`.
Categories: `academic_calendar`, `exam_timetable`, `registration_guide`,
`department_information`, `important_contacts`, `security_contact`,
`medical_contact`, `portal_help`, `payment_help`, `hostel_information`,
`student_affairs`, `about_campustel`, `how_it_works`.

Required text must be nonempty; categories/types are validated against the
existing models. `isActive` must be a boolean when supplied (defaults to true
on create). PATCH accepts only explicit supported fields and validates each
supplied value. Unknown fields and MongoDB update operators are rejected.
No model changes or data migrations were needed.

### Active content and existing USSD behavior

Inactive content remains saved but is excluded from student queries. Existing
USSD behavior returns the **newest active announcement/opportunity per category
or type**, not an archive of every matching document. Editing an older record
does not change its creation order. Deactivating the newest one can expose an
older active item in that category.

Information uses one active item per category. The API checks for an existing
active item before creating/activating a replacement and returns 409. Edit or
deactivate the existing item first. This is a simple application validation,
not a new unique index or migration: concurrent writes or direct database edits
can bypass the check. Existing duplicates are not automatically removed.

The existing `important_contacts` enum is retained. The USSD Important Contacts
screen is a navigation menu that uses `security_contact`, `medical_contact`,
`student_affairs`, and `portal_help`; it does not render a generic
`important_contacts` document. Use those specific categories for student-facing
contact details. No USSD menu was rewritten in this phase.

Long content keeps the existing explicit “Send details by SMS” flow, using the
latest database values. Opportunity SMS retains its existing concise format.
Admin content creation/updates/deletion never trigger bulk or automatic SMS.

### Verification

Run `cd server && npm test` for local regression and content validation tests.
The opt-in `TEST_MONGODB_URI` suites use disposable databases named
`campustel_test_*` and drop them afterward; never point them at production data.
The new content integration suite creates through authenticated admin HTTP,
reads actual MongoDB records, and checks the USSD HTTP endpoint before and after
edits, deactivation and reactivation. It verifies updated SMS details with the
SMS provider mocked. It also covers deletion, authentication, validation,
search/filter/pagination and duplicate active Information conflicts.

Run `cd admin && npm test` for browser checks, including all Phase 4B/4C tests
and content CRUD, filters, pagination, mobile forms/navigation, delete
confirmation, error states and protected routes. Browser fixtures exist only in
tests. Run `cd admin && npm run build` for the production build.

The referenced `design-reference/admin-dashboard-reference.png` was absent from
the workspace; Phase 4D follows the existing Phase 4B/4C components, CSS variables,
navy sidebar and indigo actions. No packages, uploads, rich text, scheduled jobs,
bulk messaging or additional phases were added.
