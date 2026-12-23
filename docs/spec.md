# Pick a Target — Specification

> **What this document is for:** It answers *what are we building, and why?* It is agreed before any design or code, and it is the source of truth for requirements.

Status: Approved on 21 December 2026
Last updated: 2026-12-22

The approved look, wording and page behaviour are in `docs/design/design.md`, called "the design" here. This document does not repeat them.

---

## 1. Purpose

Let archers at The High Weald Archery Club see every free indoor target for the week on one page, and book several sessions with one press.

Some archers do not use the club's booking system, because it takes too long. The design (section 2) describes the problem. The app starts with the owner and one friend. The goal is that the whole club uses it.

---

## 2. Background

* The club takes indoor bookings on Picktime, a booking service it does not own. The public page is `https://www.picktime.com/thwac`. No one needs an account to book.
* The hall has 4 targets. Each is split into two halves, so an archer books one of 8 half-targets: 1a, 1b, 2a, 2b, 3a, 3b, 4a, 4b.
* A slot is one hour. Slots start every hour from 07:00 to 22:00, London time.
* A day's slots open 7 days ahead, at midnight London time. They are first come, first served.
* Booking is free.
* The club's rules: book 3 hours at most. You may extend by up to 3 more hours in your final hour, if the target is free. Cancel if you cannot come. The 3-hour rule is guidance: the club does not enforce it, and an archer can book again when the range is quiet.
* This app is not made or approved by Picktime. Picktime could change or block it. If that happens, archers book on Picktime as before.

---

## 3. Goals and non-goals

### Goals

1. An archer sees which half-targets are free, for every hour of today and the next 7 days, on one page.
2. An archer books several hours, on several days, with one press of **Book**.
3. An archer gives their details once for the whole booking.
4. The app tells the truth about every hour: booked, taken or not known.
5. The app costs £0 a month to run.

### Non-goals

* Replacing Picktime. The app sits on top of it, to make booking simple. Picktime stays the only record of bookings, and archers can use both.
* Cancelling. Picktime emails the archer for each booking, and that email lets them cancel.
* Guests. A booking is for the archer who makes it. Picktime's optional "additional archer" field is not shown.
* Showing who made a booking.
* Accounts, passwords or payment.
* Outdoor sessions, or other clubs.
* Booking on a schedule. The owner's PicktimeAutomation does that. It is a separate project: this app does not call it, change it or use its Azure resources.

---

## 4. Current state of the code

The API reads the week from Picktime, and a bare page shows the free hours. Booking, the shared reads and the designed page are not built yet. The design has a clickable mock-up with invented bookings. It is a reference, not code to build on.

---

## 5. External interfaces

Picktime is the only external system. Its address is `https://www.picktime.com/`.

* These are the calls that its own booking page makes. The facts below were captured by the owner in September and October 2026, and by read-only tests on 20 December 2026.
* Times are integers in the form `yyyyMMddHHmm`, in London time. For example, `202612221700` is 17:00 on 22 December 2026.
* A web page on another site cannot call Picktime from the browser. Picktime's responses do not allow it (no CORS).

### 5.1 Read the free hours

One call covers one half-target on one day.

```
GET /endpoint/1.0.0/ia/slots
```

| Parameter | Value |
| --- | --- |
| `schedulerId` | The half-target's id, from section 5.4 |
| `dateAndTime` | `yyyyMMdd0000`, the day wanted |
| `endDate` | `yyyyMMdd0000`, the next day |
| `locationId`, `accountId` | From section 5.4 |
| `duration`, `slot` | `60` |
| `eventType` | `resource` |
| `offBooking`, `isSpecificLink` | `false` |
| `serviceClassId` | Empty |
| `timezone` | `Europe/London` |
| `v3`, `withFullDays` | `true` |
| `_` | The current time in milliseconds |

Response, shortened:

```json
{
  "status": true,
  "message": "Success",
  "data": [202612221700, 202612221800, 202612221900],
  "version": "1.0.0"
}
```

Notes:

* `data` lists only the free start times. A booked hour and a past hour are both simply absent.
* It needs no token.
* The whole week is 64 calls (8 half-targets, 8 days). Together they took about 3 seconds.

### 5.2 Book one hour

```
POST /endpoint/1.0.0/ia/save/event
content-type: application/json; charset=utf-8
scantoken: <token>
```

```json
{
  "account_id": "<account id>",
  "send_sms": false,
  "location": "<location id>",
  "start_date_time": 202612221700,
  "duration": 60,
  "cost": 0,
  "type": "resource",
  "resources": ["<half-target id>"],
  "fname": "Robin",
  "lname": "Sample",
  "email": "robin@example.com",
  "mobile_number": "",
  "mobile_number_ext": null,
  "alt_mobile_number": "",
  "alt_number_Ext": null,
  "address": null,
  "city": null,
  "state": null,
  "zip": null,
  "notes": "",
  "birth_month_date": "month-selectDate",
  "birth_year": "",
  "booking_addnl_fields": "{\"ADDITIONAL ARCHER\":\"\"}",
  "payment_required": false,
  "timezone": "Europe/London"
}
```

| Result | HTTP status | Body |
| --- | --- | --- |
| Booked | 200 | `"status": true`, `"message": "Appointment fixed"`, and the booking id in `data.id` |
| Already taken | 200 | `"status": false`, `"message": "Another event or booking is overlapping with this time."` |
| Bad token | 401 | `"status": false`, `"message": "Auth token validation error"` |

Notes:

* Send every field exactly as shown. Odd values, such as `month-selectDate` and `alt_number_Ext`, are correct.
* `booking_addnl_fields` is text that holds JSON, not an object. The additional archer in it is always empty.
* `status` is the only sign that an hour was taken, because the HTTP status is 200.
* One booking takes about 6 to 7 seconds.
* Picktime emails a confirmation to the archer for each hour booked.

### 5.3 Token

* A booking needs a `scantoken`. It is an anonymous token that Picktime puts in its public booking page. It names no person.
* It has no expiry date. One token still worked after 6 months.

### 5.4 Ids

These are visible to anyone who opens the club's public booking page.

| Item | Id |
| --- | --- |
| Account | `4fcc15b7-663d-4320-9d23-bc1f8fc0b669` |
| Location | `dd0a2b7e-dc32-4100-b3a0-362621c944bc` |
| 1a | `bb60b337-b8ad-4ac5-bf53-2a7a7eec345d` |
| 1b | `ee03040a-c176-4c72-9219-12c1488f9591` |
| 2a | `4b085024-7204-4293-9bf8-c4c65e1044b7` |
| 2b | `48fcab1d-9b0b-4e2f-a539-b3d00364a0b5` |
| 3a | `81f2dd0e-b8e5-4703-8ad6-6238cdf27282` |
| 3b | `801cd1fc-aa49-44cb-8c19-7c511a8f2505` |
| 4a | `611d086a-0cc7-419d-b40b-e73bc71add6c` |
| 4b | `23c8f151-9003-4154-887d-44951ce474c2` |

### 5.5 Calls seen but not tested

* `holdSlot` holds a slot for 10 minutes.
* `DELETE /endpoint/1.0.0/ia/event/{id}` cancels a booking.
* The club can turn on a captcha in Picktime. It is off today.

---

## 6. Functional specification

### 6.1 Showing the week

1. WHEN the page opens, THE SYSTEM SHALL show today and the next 7 days, with every hour from 07:00 to 22:00 and all 8 half-targets.
2. The days and hours SHALL follow London time, whatever the time zone of the device.
3. THE SYSTEM SHALL show an hour as past WHEN its start time has passed.
4. THE SYSTEM SHALL show an hour that has not started as free WHEN Picktime lists it, and as booked WHEN Picktime does not.
5. WHEN a read from Picktime fails, THE SYSTEM SHALL try that read once more. A read changes nothing, so this is safe.
6. WHEN any half-target still cannot be read for a day, THE SYSTEM SHALL show that whole day as not loaded, and offer to try again. It SHALL NOT show those hours as free or as booked.
7. WHEN an archer comes back to the page after more than a minute away, THE SYSTEM SHALL read Picktime again. A pick that is no longer free, or whose hour has started, SHALL be removed, and the page SHALL say which one. A pick on a day that does not load SHALL stay.
8. Week view and day view SHALL show the same data and the same picks (the design, section 5).

### 6.2 Your details

1. First name, last name and email are required. **Your target** is **Any** or one of the 8 half-targets. It starts on **Any** for a new archer.
2. WHEN a required detail is missing or the email is not valid, THE SYSTEM SHALL book nothing and say what to fix (the design, section 7). A valid email has the form `name@domain.ending`, with no spaces. A name can have at most 50 characters, and an email at most 254.
3. WHEN an archer books with valid details, THE SYSTEM SHALL remember the first name, last name, email and **Your target** in that browser, and fill them in on the next visit.
4. An archer can press **Forget me**. THE SYSTEM SHALL then clear the four details from the page and from that browser.
5. WHEN the browser does not allow saving, the page SHALL still work, with empty details on each visit.

### 6.3 Picking hours

1. An archer can pick hours in the grid, or with "Add hours by day and time". The design, section 6, gives the rules for both, including how the app chooses a half-target.
2. An archer can only pick an hour that is free.
3. Picks on different days and half-targets SHALL go into one booking.
4. WHEN **Your target** is **Any**, THE SYSTEM SHALL choose the half-target that is free for the most of the time wanted. WHEN several are equally free, it SHALL choose one of them at random, so that new archers are not all sent to the same target. WHEN **Your target** is a half-target that is booked, and several others are equally free, it SHALL choose the first of them in the order 1a to 4b.
5. An archer can remove one pick, or clear every pick with one press. This changes picks only, never hours that are already booked.
6. WHEN an archer picks more than 3 hours in a row on one day, THE SYSTEM SHALL warn that the club asks for 3-hour blocks. This is a warning only. **Book** still books every picked hour.

### 6.4 Booking

1. WHEN the archer presses **Book**, THE SYSTEM SHALL book each picked hour once, in time order, and show the result of each hour as it arrives.
2. One hour that fails SHALL NOT stop the others.
3. THE SYSTEM SHALL NOT send an hour a second time by itself, because the first try may have worked.
4. WHEN booking ends and the archer closes the pop-up, THE SYSTEM SHALL read the booked days again from Picktime itself, not from a shared read (section 6.7), so the grid shows the new bookings.

### 6.5 Outcome of each hour

| Outcome | Meaning | What the archer needs to know |
| --- | --- | --- |
| Booked | Picktime said `status: true` | It is booked. An email is coming, and they can cancel from it |
| Taken | Picktime said the time overlaps | Someone else has it |
| Not booked | Picktime refused it for another reason, such as a bad token | It is not booked, and trying again may not help |
| Not known | No clear answer, such as a timeout or a lost connection | It may be booked. Check your email before trying again |

The design, section 7, gives the words for each. It shows Not known as "Check email".

### 6.6 Worked examples

The owner's example week, on Sunday 20 December 2026, with **Your target** set to 2b. The bookings are the invented ones in the design's mock-up.

| Action | Expected result |
| --- | --- |
| Add Tue 22 and Thu 24, 17:00 to 20:00 | 4 hours added. Tuesday is on 2a, because 2b is booked. Thursday has 17:00 on 1b, and the message says 18:00 and 19:00 are full. |
| Add Sat 26 and Sun 27, 19:00 to 20:00 | 2 hours added. Saturday is on 1a, because 2b is booked. Sunday is on 2b. |
| Add the same days and times again | Nothing is added |
| Set **Your target** to **Any**, then add Wed 23, 07:00 to 09:00, when all 8 are free | 2 hours added, both on the same half-target. It can be any of the 8. |
| Pick Tue 22, 17:00 to 21:00 | The 3-hour warning shows. **Book** still books all 4 hours. |
| Pick Tue 22, 10:00 to 13:00 and 17:00 to 20:00 | No warning. These are two 3-hour blocks. |
| Press **Book** for the 6 hours added in the first two rows | 6 hours are booked, one result for each |
| Press **Book** with no email | Nothing is booked. The email field is marked. |
| Press **Book**, and someone took Tue 18:00 first | 5 hours are booked. Tue 18:00 shows Taken. |

### 6.7 Non-functional requirements

| Subject | Requirement |
| --- | --- |
| Speed | The whole week shows within 5 seconds on a 4G phone connection. The first visit after a quiet time can take up to 15 seconds, and the page shows that it is loading. |
| Freshness | The grid is never more than 60 seconds old when the page opens. |
| Load on Picktime | Archers who open the page within 45 seconds of each other share one set of reads, so more users do not mean 64 more calls each. |
| Cost | £0 a month, within free allowances. |
| Privacy | Names and emails are saved only in the archer's own browser, and go to Picktime only when they book. The app's server does not store them or write them to a log. |
| Security | The app sends to Picktime only the calls in sections 5.1 and 5.2, for this club only. It refuses any other half-target, a past hour, or a day outside the 8 shown. |
| Access | Anyone with the link can use the app, with no code or sign-in, as on Picktime's own page. The app asks search engines not to list it. |
| Fair use | One internet connection can book at most 30 hours in 10 minutes. After that the app refuses each further hour, shows it as Not booked, and says to wait. |
| Fault finding | The app records the outcome of each hour, and the reason Picktime gave, so the owner can see why bookings fail. The record holds no name and no email. |
| Phones | The page works at 360 px wide, by touch. Each target bar is at least 4 px wide. |
| Browsers | The current versions of Chrome, Edge, Firefox and Safari, including Safari on an iPhone. |
| Accessibility | Everything works with a keyboard. Text has a contrast of at least 4.5 to 1. A screen reader says the day, the hour and the free half-targets. |
| Appearance | It matches the design, in light and dark. |

### 6.8 Edge cases

| Case | Expected result |
| --- | --- |
| A picked hour passes, or is taken, before **Book** is pressed | That hour fails with its own result. The rest are booked. |
| The page stays open past midnight | The next read shows the new day. Yesterday is gone. |
| The clocks change during the week shown | Hours stay in London time. 17:00 is still 17:00. |
| The connection drops while booking | Hours without an answer show Not known. |
| The page is closed while booking | Hours already sent may be booked. The pop-up asks the archer to keep the page open. |
| **Book** is pressed twice | Each hour is sent once. |
| Two archers book the same hour at the same time | Picktime decides. One gets Booked, the other gets Taken. |
| The owner's PicktimeAutomation has already booked the hour | It shows as booked, with nothing to say it is the owner's. Booking the same time here gives the owner a second target. |
| The owner books here between 00:00 and 01:00, on a day the automation runs | The automation can then book its second-choice target for the same hour. The owner avoids that hour. |
| Picktime turns on a captcha, or blocks the app | Bookings show Not booked, or Not known when Picktime gives no clear answer. The archer can still use Picktime. |

---

## 7. Open questions

None. Every question is answered in the section it affected.

---

## 8. Assumptions

1. An hour that Picktime does not list, and that has not started, is booked. Picktime gives no reason, so a closed hour looks the same.
2. The token keeps working for months. If it stops, it can be replaced without a code change.
3. An archer may pick two half-targets for the same hour, in day view.
4. The app shows what Picktime offers all year. It has no season rule of its own.
5. The club keeps the same 8 half-targets and one-hour slots.

---

## 9. Definition of done

* An archer books 3 sessions on 3 different days with one press of **Book**, and gives their details once.
* Every hour the app shows as Booked is on Picktime, and its confirmation email has arrived.
* The free and booked hours match Picktime's own page, for all 8 half-targets on 8 days.
* The worked examples in section 6.6 pass as tests.
* The owner and their friend have each booked from their own phone.
* The running cost for the first month is £0.
