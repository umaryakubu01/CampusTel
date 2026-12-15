# CampusTel Phase 3: student academic USSD and SMS

The top-level CampusTel menu is unchanged. Academic Information now shows exactly:

```text
1. Exam Timetable
2. Academic Calendar
3. Registration Guide
4. Department Contacts
0. Back
```

Academic Calendar and Registration Guide still use the existing Information records. The old general Important Contacts and Department Information entries are no longer in this submenu. Emergency contacts, Help, incidents, support, updates, and opportunities retain their existing routes.

## Student flow

Example: `1` English → `2` Academic Information → `1` Exam Timetable → enter `itf` → select the offered `100` level → use `1` Next for later pages or `2` Send by SMS. The code is trimmed and normalized to `ITF`; an unknown or inactive code gets a retry prompt. The level list comes from published timetable records for that active department and the centrally configured current session and semester. Students cannot choose a different session or semester. Entries are sorted by date, start time, then course code. The screen includes course code, date, start time and venue; title/end time appear when space allows. Page navigation does not silently remove entries. If there is no current published timetable, the screen says “Timetable Not Released” and offers Back.

Example: from Academic Information choose `4` Department Contacts. A validated code from the same provider session can be reused with `1`, or changed with `2`. Choose Head of Department, Examination Officer, Level Adviser, or Department Office. Level Adviser asks for a level. A record must be both approved and active to appear. The detail screen shows official name, phone and office location, plus office hours if present. `1` requests SMS. Unavailable contacts remain hidden and show a friendly message.

Both flows have English and Hausa prompts. Department codes and stored institutional names are displayed as data, without translating user input or altering the official records. `0` goes Back through the existing replay-based navigation. The provider `sessionId` and phone number bind a short-lived in-memory cache of the validated department and SMS callback results. It expires after 15 minutes and is not shared across session IDs. A repeated SMS callback with the same text and session ID reuses the first provider result, including while the first attempt is pending. A callback without a valid session ID cannot request these new SMS messages.

## Public data boundary and SMS

Department lookup uses `{ code: normalizedCode, isActive: true }`. Timetable level and record queries include the selected `departmentId`, `status: published`, `academicSession: currentAcademicSession`, and `semester: currentSemester`. Contacts use `{ departmentId, contactType, status: approved, isActive: true }`, plus level for advisers. Queries project only needed public fields. No admin-account query is reachable from the student flow.

The existing `sendSms` service validates international numbers, checks Africa's Talking's recipient acceptance response, and contains provider failures. A USSD success message states only provider acceptance, never confirmed handset delivery. The new timetable message is capped near two GSM-7 concatenated segments (300 ASCII characters) or two Unicode segments (134 characters). If all exams cannot fit, it states how many were included and directs the student to USSD for the remainder. Contact SMS uses the same cap and names any details that must be viewed on USSD. No automatic retry is performed after a timeout, so uncertain delivery does not create duplicate charges. SMS failures are logged through the existing redacting service; no credential is returned to students.

The in-memory cache is per API process. Multiple server replicas would require a shared, expiring cache for cross-replica department reuse and duplicate-SMS protection. The existing incident/support SMS paths are unchanged. USSD response length also depends on the institution's venue/name lengths and provider device limits; long individual fields may require the SMS option.

## Local verification

Run `npm test` from `server`. Database tests require a disposable loopback MongoDB replica set and `TEST_MONGODB_URI` naming a `campustel_test_*` database. The Phase 3 integration test checks English/Hausa menus, lowercase/invalid/inactive department codes, current published levels, chronological pages, contact publication filters, session reuse and isolation, SMS formatting/acceptance/failure, duplicate callbacks, invalid phone numbers, and missing settings. The full suite also covers the unchanged incident/support, updates, opportunities, administrator authorization, and existing SMS paths. SMS providers are mocked in automated tests; no real messages are sent.

For a manual Africa's Talking sandbox check, use a disposable local database with reviewed test departments, current academic settings, a published timetable, and an approved active contact. Configure `AT_USERNAME=sandbox` and a sandbox `AT_API_KEY` in the local server environment, then start the API. Expose the local `/api/ussd` POST endpoint through a temporary public HTTPS tunnel and set that URL as the sandbox USSD callback for your test service code. Register a test phone number in the [Africa's Talking simulator](https://simulator.africastalking.com:1517/), dial the sandbox code there, and follow the examples above. Inspect the simulator inbox for an SMS request; a sandbox SMS is simulated and is not delivered to a handset. The [official sandbox setup guide](https://help.africastalking.com/en/articles/1170660-how-do-i-get-started-on-the-africa-s-talking-sandbox) describes the dashboard, callback, and simulator steps. Keep the tunnel and test credentials separate from production, and remove the temporary callback after testing.

## Phase 3 files

- Added `server/services/studentAcademicService.js` and `server/tests/phase3.database.test.js`.
- Updated `server/services/ussdService.js`, `server/controllers/ussdController.js`, `server/tests/ussd.test.js`, `server/tests/information.test.js`, and `server/tests/database.test.js`.
- Added this document. No React dashboard, admin permission, incident/support workflow, or unrelated USSD menu was changed in Phase 3.
