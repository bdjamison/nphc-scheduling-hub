# NPHC-HC Scheduling Hub — room policy and approval email update

This package is based on the previously working NPHC_Consolidated_Build_Recovery.zip. It is a source-code update, not a migration. It retains the existing Azure Table resource keys, reservation records, configuration, identity roles, email verification, calendar and recurring-reservation functionality. The previous room 202 storage name is intentionally retained; corrected display name is shown in the application and new approver notices.

## Install in the existing GitHub repository

1. Extract this ZIP. Do not upload the ZIP itself.
2. Open the root of the existing nphc-scheduling-hub repository. Replace the matching files and add the new files, preserving their folder paths. Commit in one operation (GitHub Desktop is suitable for uploading the directory tree). Do not delete any other repository files, especially .github/workflows, migration manifests or existing configuration.
3. The existing Azure Static Web Apps workflow should build app_location /, api_location api, and output_location dist. Check the Actions deployment result. The ZIP contains no deployment credentials and no migration workflows. No changes to the Azure app settings are required.
4. Once the app deploys successfully, refresh the public app and approver page. A hard refresh may be needed.
5. Suggested smoke tests: check 201 for 30 vs 31 and 71 attendees, check 258 inside/outside hours and check the Legacy Lounge prompt. An availability check does not create a reservation. To test real email delivery, submit an actual test request, check the approver inbox, then decline it. Do not submit real conflicting priority bookings just to test.

## Room policies

| Room | Capacity | New reservation policy |
| --- | ---: | --- |
| 201 | 70 | Minimum 31 participants unless authenticated approver |
| 202 | 15 | Available; display name James J. Martin Hospitality Lounge |
| 202 A | 31 | Existing normal hours retained pending selection of allowed days |
| 250 | 75 | Public senior/retiree activity and acknowledgement required; one occurrence per organization per calendar month |
| 255 | 30 | Available |
| 256 | 20 | Available |
| 257 | 24 | Available |
| 258 | 24 | Mon–Fri 6–10 PM; Sat–Sun 8 AM–6 PM Eastern; ordinary reservations only, no priority replacement |
| 259 | 30 | Not reservable, including by admin; no tables/chairs |
| 260 | 20 | Available |
| 261 | 30 | Not reservable, including by admin; no tables/chairs |
| Courtyard | 100 | Available |

The existing authenticated approver role is the administrative exemption role; no separate administrator group is introduced. It waives Room 201 minimum and Room 250 activity and quota requirements, not max capacity, room closure or Room 258 hours. For NPHC-HC approvers, clear the priority checkbox to request a regular single room (including 258 within its hours).

The monthly limit uses the actual event date and the requesting organization, not the submission month or email. The ten affiliated chapters (two distinct AKA chapters) are counted separately. NPHC-HC and Other public organization submissions also have the limit; recognized aliases are normalized, and custom free-text names are normalized but not verified as organizational identities. Old generic AKA rows conservatively count against either chapter. Active pending, approved and HOLD records count, except records explicitly marked admin-exempt. Revoked, declined, expired, or superseded records do not count. Recurring public requests can skip ineligible dates; only one retained occurrence per month. Existing records are not retroactively cancelled, changed or marked exempt. Approvers can see warnings on existing records; new approvals must satisfy current limits and may require declining/re-submitting older noncompliant or incomplete pending requests. Existing approved bookings can have non-scheduling details corrected without forcibly moving or cancelling them. New or changed schedules/capacities must satisfy current restrictions.

The existing NphcSecurity table stores a short-lived-in-normal-operation organization-specific lock row in partition legacy-policy while public Legacy Lounge requests are written. This serializes concurrent requests from the same canonical organization. The application releases its own lock in a finally block. If the function is interrupted before release, the row deliberately fails closed (no unsafe automatic takeover). Have an operator confirm the request is no longer processing and reconcile any partial records before removing that specific stale lock. Do not delete the security table.

## Email

New single, series and priority request notices go to the existing APPROVER_EMAILS recipients via Azure Communication Services. Each includes requester name, organization/chapter, clickable email and phone, description, resource name, attendance/capacity, exact date/day/time/duration in Eastern time, submitted timestamp and reference. Series notices include pattern, all retained dates and excluded dates; priority notices include room-by-room counts and conflicts found at submission. Legacy Lounge details are included if relevant. HTML and plain-text versions are sent together. Approval/decline remains an authenticated dashboard action; no insecure email GET links. Existing requester notifications and cancellation CC recipients are retained. Email addresses and telephone numbers are not exposed on the public calendar.

## Verification

- Vite production compilation passed using the existing pinned frontend dependency versions.
- API JavaScript syntax checks passed.
- 10 local tests passed using in-memory Azure Table and captured-email mocks. No real Azure credentials, deployed services or real email deliveries were used.
- Run tests using Node 22+ (module mocking support required): from api, install dependencies and run `node --experimental-test-module-mocks --test tests/*.test.js`.
- Azure cloud deployment and ACS delivery were not tested in production. Build success locally is not a guarantee of Azure provisioning success.
