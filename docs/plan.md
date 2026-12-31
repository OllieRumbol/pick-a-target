# Pick a Target: Plan

> **What this document is for:** It answers *how will we build it?* It turns the approved requirements in spec.md into a design, and it is agreed before any code is written.

Status: Approved on 21 December 2026
Last updated: 2026-12-31

"The design" means `docs/design/design.md` and its mock-up.

---

## 1. Approach

A static React page, and a small C# API beside it. Both are deployed together to one Azure Static Web App on the Free plan.

1. The page asks the API for the week. The API makes the 64 Picktime reads, and shares the answer between archers for up to 45 seconds.
2. The archer picks hours. This happens in the browser only.
3. The page sends one booking request for each hour, one after the other. The API sends each one to Picktime once, and returns its outcome.

There is no database. Names and emails pass through the API and are not kept.

### 1.1 Options considered

**The page**

| Option | Pros | Cons |
| --- | --- | --- |
| Vite and React | Made for a single page of static files. The owner's portfolio already uses it, so its setup can be copied. | Not the owner's first idea. |
| Next.js, exported to static files | The owner's first idea. Its static export is not in preview on Azure. | Its main benefits (server rendering, server routes, page routing) are not used. It adds rules and settings for them. |
| Next.js with its own server part | One language, and one project. | Azure's support is in preview. It does not support the local emulator, or an Azure Functions API beside it. |

Chosen: Vite and React. The app is one page, its data changes every minute, and search engines must not list it. Those are the three things that Next.js would help with, and none applies.

**The API**

| Option | Pros | Cons |
| --- | --- | --- |
| C# on .NET 10, in the Static Web App's own Functions | The owner's main language. .NET 10 is on Azure's supported list with no end date. PicktimeAutomation has a working pattern for the same calls. | Two languages in one repository. |
| Node.js 22, in the same place | One language. | 22 is the newest Node.js version offered there. The Picktime client would be written from nothing. |
| A separate Function App | Its first request may be faster (section 9, risk 1). | It needs a storage account, which costs money, and a second deployment. |

Chosen: C# on .NET 10, in the Static Web App's own Functions.

---

## 2. Configuration

API settings. In Azure they are the Static Web App's environment variables. Locally they are in `local.settings.json`, which git ignores.

| Setting | Example | Notes |
| --- | --- | --- |
| `Picktime__ScanToken` | *(secret)* | **Secret.** The token in spec section 5.3. The owner copies a new one from the club's public booking page. It is not taken from PicktimeAutomation. |
| `Picktime__BaseUrl` | `https://www.picktime.com/` | Locally it is the fake Picktime (section 7.1), so a local run cannot make a real booking. |
| `FUNCTIONS_WORKER_RUNTIME` | `dotnet-isolated` | Local and CI runs only. In Azure, `staticwebapp.config.json` sets the runtime. |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | *(set by Azure)* | Azure added this setting when Application Insights was turned on, on 23 December 2026. |

* The API does not start when the token or the address is missing. A missing token must not look like a refused booking.
* A space or a line break at the ends of the token is removed. The API does not start when one is inside the token, or when the token holds a letter that is not ASCII, because the copy is then damaged.
* The ids in spec section 5.4 are constants in the code. They are public, and spec section 8 assumes they do not change.
* `local.settings.example.json` is in the repository, with the fake Picktime's address and an invented token. A new clone and CI copy it to `local.settings.json`.
* The page has no settings. It calls `/api` on its own address. Locally and in the browser tests, Vite's proxy passes `/api` to the local API.
* GitHub holds two secrets: `AZURE_STATIC_WEB_APPS_API_TOKEN`, the deployment token, and `SITE_HOST_NAME`, the site's host name, so that GitHub hides it in the deploy log (section 6). The owner adds both before the merge that first deploys.

---

## 3. Architecture

### 3.1 Components

```
src/web/                          The page (Vite, React, TypeScript)
  src/pages/booking/              The one page, and the parts only it uses
  src/booking/                    Rules in plain TypeScript: choosing a half-target, runs, the 3-hour warning
  src/services/                   Calls to /api, and the saved details
  src/styles/                     The design's colours and sizes, as CSS variables
  e2e/                            Browser tests, and the fake Picktime
  scripts/                        Helpers for the local run, such as copying the example settings
  public/favicon.svg              The icon in the browser tab
  public/staticwebapp.config.json Azure's runtime version and response headers

src/PickATarget.Functions/        The API host: two HTTP functions, the header and error middleware,
                                  and the log setup
src/PickATarget.Services/         Picktime client, week reader, booking service, fair-use limit, London clock

tests/PickATarget.Services.Tests/
tests/PickATarget.Functions.Tests/
```

The solution file, `Directory.Build.props` and `Directory.Packages.props` are at the repository root.

### 3.2 Existing code to follow or reuse

The pattern is copied by hand. The projects do not share code, and PicktimeAutomation is not changed.

* `PicktimeAutomation.Services/PicktimeApiService.cs`: how it builds the read, and how it sorts the booking answers.
* `PicktimeAutomation.Services/BookingPayload.cs`: the exact field names of a booking.
* `PicktimeAutomation.Services/ServiceCollectionExtensions.cs`: two HTTP clients, one for reads and one for bookings. Here the one more try for a read is in `PicktimeClient` itself, not a handler on the read client, so it can never reach a booking. The booking client follows no redirect, because that would send the booking again, and keeps no cookies, because they would link one archer to the next.
* `PicktimeAutomation.AzureFunctions/Extensions/TelemetryExtensions.cs` and `host.json`: how it sends every log line to Application Insights.
* `portfolio`: ESLint, Prettier, TypeScript, Vitest and Playwright setup, `ci.yml` and `dependabot.yml`.
* `docs/design/booking-page.html`: the look, and the rules for choosing a half-target. It is a reference, as spec section 4 says. Its styles are carried over. Its script is written again as tested TypeScript.

One thing must **not** be copied: the automation logs the text of a broken booking answer, which can hold a name and an email. Spec section 6.7 does not allow that here.

### 3.3 Interfaces and contracts

Only the page uses this API.

**Read the week**

```
GET /api/week
GET /api/week?fresh=2026-12-22,2026-12-24
```

```json
{
  "days": [
    { "date": "2026-12-22", "loaded": true, "free": { "1a": [7, 8, 17], "1b": [], "2a": [17, 18] } },
    { "date": "2026-12-23", "loaded": false, "free": null }
  ]
}
```

* `days` always has 8 entries, today first, in London time. `free` has all 8 half-targets, and holds start hours. The example is shortened.
* `fresh` names the days to read from Picktime again, as spec section 6.4 needs after a booking. A day outside the 8 is ignored.
* The status is 200 even when no day loaded. The page then shows "Picktime isn’t answering".
* A call with `fresh` and its own `Headers` entry, or with any body, gets 400 with Problem Details (section 6). A call without `fresh` has no limit, so it is not checked.

**Book one hour**

```
POST /api/bookings
content-type: application/json
```

```json
{ "date": "2026-12-22", "hour": 17, "target": "2a", "firstName": "Robin", "lastName": "Sample", "email": "robin@example.com" }
```

| Status | Body | The page shows |
| --- | --- | --- |
| 200 | `{ "outcome": "booked" }`, or `taken`, `notBooked` or `notKnown` | The outcome in spec section 6.5 |
| 400 | Problem Details, with `"reason": "started"` when the hour has started | Not booked. The words for a started hour are different |
| 429 | Problem Details | Not booked, with the fair-use words |
| Any other status, no answer, or no answer after 60 seconds | | Not known |

**Saved in the browser**

`localStorage`, key `pick-a-target.details`: `{ "firstName", "lastName", "email", "target" }`. A value that cannot be read is treated as empty.

### 3.4 Data model

None. Nothing is stored on the server. The shared week and the fair-use counts are held in memory, and are lost when Azure stops the app.

### 3.5 Key decisions

| Decision | Choice | Why | Alternatives rejected |
| --- | --- | --- | --- |
| Where the 64 reads happen | In one API call, at most 16 reads at a time for the whole copy of the app | A test on 21 December 2026 read the week in 1.6 s with 16 at a time, and 4.1 s with 8. No read failed. 32 took 1.0 s, but puts more load on Picktime for little gain. | One API call for each day: 8 calls, and more chances for a slow first request. |
| Sharing the reads | A small class of our own. It keeps one read for each day, for 45 s from the start of the read. | One caller reads while the others wait. 45 s leaves room for the read and the download, so the grid stays inside spec section 6.7's 60 s. A failed day is never kept. A test of about 10 lines of code on 21 December 2026 confirmed this. | `HybridCache`: two fresh reads can join each other, an old read can replace a newer one, and a test clock does not expire it. A shared store such as Redis: it costs money. |
| Fresh days after a booking | The page names the days. Each fresh read starts its own read of those days, and becomes the shared copy at once. An older read that ends later does not replace it. | The new booking must show, even when two archers finish at the same moment. The same test covered both cases. | Clear the shared copy when a booking ends: a read that is already running would still give the old answer. |
| One hour in each booking call | Yes, one after the other | Azure stops an API call after 45 s, and an hour takes 6 to 7 s. It also gives a result for each hour as it arrives. | All hours in one call: 7 hours or more would be cut off. |
| Refresh when the archer returns | TanStack Query, with data out of date after 60 s, and `retry: false` | It reads again when the page becomes visible and its data is old, which is spec section 6.1.7. By default it tries a failed read 3 more times. The API has already tried again, so that is off. | Hand-written timers and focus events. |
| Fresh reads | At most 30 calls with `fresh` for one visitor's address (section 6) in 10 minutes. After that it gets the shared copy. | A fresh read skips the shared copy, so without a limit one visitor could cause endless reads, on Picktime and on the API's allowance. 30 covers the most hours that can be booked in that time. | No limit. |
| Sending the bookings | A plain loop with `fetch` | It must never retry, or wait for the connection to come back. | TanStack Query's mutations: more settings to get right, for no gain. |
| Fair-use count | In memory, by the visitor's address (section 6), over the last 10 minutes | It is free, and no address is stored. | A storage table: it costs money, and stores addresses. |
| API style | Azure Functions with HTTP triggers | The Free plan offers nothing else. So the owner's rule to use controllers cannot apply. | Controllers. |
| Test copies of the site | None. Only `main` is deployed. | Azure copies the settings to every test copy, so each pull request would get a public page that makes real bookings. | Azure's preview environments. |
| Fonts | Outfit and Inter from the `@fontsource-variable` packages, served with the page. Latin letters only. | No call to Google, so no visitor's address goes there. Both have an open licence (OFL-1.1). | Google Fonts, as in the mock-up. |
| Styling | CSS Modules, with the design's colours and sizes as CSS variables | The mock-up is already plain CSS, so it carries over. | A UI library: it would fight the approved look. |

### 3.6 Design direction

Approved in the design. This plan adds nothing to it.

---

## 4. Error handling

### 4.1 Reading a day from Picktime

Each read has 5 seconds, and is tried once more when it fails. The whole week has 20 seconds, counted for each day from the start of its read. A day with any half-target missing is `loaded: false`.

| Situation | Behaviour |
| --- | --- |
| Network error, timeout, any status but 200, `status: false`, or a body that cannot be read | Try once more, then the day is not loaded. The reason is logged. |
| The week's 20 seconds end | The days still being read are not loaded. The others are returned. |
| The archer closes the page | The read stops, unless another archer is waiting for the same day. |

### 4.2 Booking an hour

The booking has 25 seconds, which leaves time inside Azure's 45. **It is never sent twice**: the booking client has no retry, and neither does the page.

| Situation | Outcome |
| --- | --- |
| 200 with `status: true` | Booked |
| 200 with `status: false`, and the message says the time overlaps | Taken |
| 200 with `status: false`, and any other message | Not booked |
| 401, 403 or any other 4xx | Not booked |
| 5xx, network error, timeout, a 200 with a body that cannot be read, or any other status, such as a redirect | Not known |
| The archer closes the page | The call to Picktime carries on to its end, so that the outcome is logged |
| Fair-use limit reached | 429, and nothing is sent to Picktime |
| Unexpected error in the API | 500 with a general message. The page shows Not known. |

An hour counts towards fair use when it is sent to Picktime, whatever its outcome.

### 4.3 In the page

| Situation | Behaviour |
| --- | --- |
| `/api/week` fails or takes more than 45 seconds | "Picktime isn’t answering", with **Try again** |
| A later read fails while a week is on screen | The old week stays, with a message and **Try again** |
| The browser refuses `localStorage` | The page works, and remembers nothing |

---

## 5. Observability

Application Insights, turned on for the Static Web App. The functions write with `ILogger`, and sampling is off, as in the telemetry files in section 3.2, so that no booking is missing from the log.

| Event | Fields |
| --- | --- |
| Each booking | Date, hour, half-target, outcome, Picktime's HTTP status, its message cut to 200 characters, and the time taken |
| Each week read from Picktime | Days read, days not loaded, the first reason, and the time taken |
| Fair-use limit reached | The count only, not the address |

* The HTTP client's own log lines are kept at Warning and above. Otherwise each week read writes 256 lines, and the daily cap in section 8.1 stops the log.
* Picktime writes the message, so it could repeat what the archer typed. The names, the email and the token are taken out of it before it is logged.
* When Picktime gives no answer that can be read, the line holds the app's own words for it, in place of the message.
* Never logged: names, emails, the token, the visitor's address, or any part of a booking answer except its message.
* To see why bookings fail, the owner opens **Logs** in Application Insights and runs a saved query. The README holds it. Many "Auth token validation error" lines mean that the token must be replaced.

---

## 6. Security

| Item | Decision |
| --- | --- |
| Token | Only in Azure's settings and the local settings file. Never in the page, the repository or the log. |
| What the API can do | It builds both Picktime calls itself from the date, the hour and the half-target name. It passes on no address, id or field from the page. |
| Visitor's address | The limits use the second-to-last entry of the original `X-Forwarded-For`, without its port. Azure adds the last two entries: the visitor's address, then its own proxy's. Anything a visitor sends lands before them, so it is not used. The code reads the header from the function trigger's data, because the request itself holds only the proxy's address. A request with its own `Headers` entry, in the query string or the body, is refused, because it would replace the real headers there. Requests with no usable address share one count. |
| Input checks | The date is one of the 8 days, the hour is 7 to 22 and has not started, the target is one of the 8, and the names and the email follow spec section 6.2. |
| Other websites | The API sends no CORS headers and accepts only JSON, so another site's page cannot book through an archer's browser. |
| Page headers | A content security policy that allows only the site itself, `X-Content-Type-Options`, `Referrer-Policy`, and no framing. |
| Search engines | `X-Robots-Tag: noindex, nofollow` on the page. The API sends the same header itself, because Azure's global headers do not reach API answers. |
| Caching | `Cache-Control: no-store` on both API answers. |
| Content type | `X-Content-Type-Options: nosniff` on every API answer, as on the page, so that a browser never reads an answer as a page. |
| Repository | Public, as PicktimeAutomation is. That project already shows how Picktime's calls work. The README and the About box do not give the address of the live site. The deploy log prints it, so the deploy job uses the secret that holds it, and GitHub hides it in the log. GitHub does not promise to hide every value, so the first deploy's log is read, and deleted if it shows the address. `main` and the release branch are protected: changes only through a pull request, the tests must pass, and no force pushes. No one can bypass this. GitHub Free allows it only for a public repository. |
| Dependencies | `dependabot.yml` for `npm`, `nuget` and `github-actions`, set up as in the owner's GitHub rules. CI fails on a known high vulnerability. Dependabot does not update Azure Functions Core Tools in `ci.yml`, so the owner updates its version and checksum by hand. |

---

## 7. Testing

### 7.1 Principles

* C#: MSTest. Picktime is replaced at the HTTP level with a hand-written handler, and time with `FakeTimeProvider`, which the shared copy and the limits also use.
* TypeScript rules: Vitest, without a browser. Page parts: React Testing Library, with the API replaced by MSW.
* Browser tests: Playwright, with axe for accessibility. CI runs Chromium, Firefox and WebKit. The owner's PC runs Chromium and WebKit, because Playwright's Firefox does not start there.
* The browser tests use the built page, with the headers from `staticwebapp.config.json`, so that the content security policy is tested too. The clock is fixed and `/api` is replaced, so that the example week is always the same.
* One set of browser tests uses the real API host and a **fake Picktime**, a small script that answers the two calls in spec section 5. It proves that the parts work together. CI installs Azure Functions Core Tools for this from Microsoft's release on GitHub, and checks its checksum.
* **No automatic test calls Picktime.** The owner makes the first real booking by hand.

### 7.2 Tests

| # | Test | Spec | Defect it catches |
| --- | --- | --- | --- |
| 1 | The read is sent with every parameter, for the right London day | 5.1 | A changed or missing parameter gives a wrong grid |
| 2 | The booking body equals the example, field for field | 5.2 | A "tidied" field name makes Picktime refuse every booking |
| 3 | Each answer in section 4.2 gives its outcome | 6.5 | "Taken" shown as booked, or a timeout shown as not booked |
| 4 | A booking that times out or gets a 5xx is sent exactly once, through the real registration | 6.4.3 | A retry books the hour twice |
| 5 | A failed read is tried once more, and only once, through the real registration | 6.1.5 | No retry, or many |
| 6 | One half-target that fails makes that day not loaded, and the other 7 days load | 6.1.6 | A failed read shown as fully booked |
| 7 | 20 callers within 45 s cause 64 reads, not 1,280. After 45 s they cause 64 more | 6.7 | Each archer loads Picktime again |
| 8 | A `fresh` day is read again, even while a shared read of that day is running. Two fresh reads at once do not join, and an older read that ends last does not replace a newer one. The other days are not read again | 6.4.4 | The new booking does not show |
| 8a | The 31st fresh read in 10 minutes from one address gets the shared copy | 6.7 | One visitor causes endless reads and a bill |
| 9 | The 8 days are right just before and after London midnight, and in the weeks when the clocks change | 6.8 | The wrong day near midnight, or an hour out |
| 10 | Each check in section 6 refuses a bad request, and nothing reaches Picktime | 6.7 | The API used to book something else |
| 11 | The 31st hour in 10 minutes is refused. Another address is not. After 10 minutes it is allowed | 6.7 | No limit, or everyone is blocked |
| 12 | No log line has the name, email, token or address used in the test, for each outcome | 6.7 | Personal details in the log |
| 13 | The app does not start without a token | 5.3 | Every booking fails and nobody knows why |
| 14 | The worked examples, as rules, and the order for equally free half-targets | 6.3.4, 6.6 | The wrong half-target chosen |
| 15 | **Your target** starts on 1a, and offers the 8 half-targets only | 6.2.1 | A new archer with no target to pick with |
| 16 | The 3-hour warning shows for 4 hours in a row, and for the same 3 hours on two half-targets, and not for two blocks of 3 | 6.3.6 | A missing or false warning |
| 17 | The worked examples in the browser, from picking to the pop-up | 6.6 | The parts work alone but not together |
| 18 | Bookings go one at a time and in time order. One that fails does not stop the rest. Two presses send each hour once | 6.4, 6.8 | Lost or double bookings |
| 19 | A lost connection during booking shows Check email. The hour is not sent again when the connection returns | 6.4.3, 6.5 | An unclear hour shown as not booked, or booked twice |
| 20 | Coming back after a minute reads again, removes each pick that has gone or has started, with the message, and shows the new day after midnight | 6.1.7, 6.8 | Booking from an old grid |
| 21 | Loading, Picktime down, one day missing, first visit, and a later read that fails match the design. A failed read is asked for once | 6.1, 6.2 | A blank page |
| 22 | Details are saved after a booking, filled in next time, and cleared by **Forget me**. The page works when saving is refused | 6.2 | Details lost, or kept after Forget me |
| 23 | A device in another time zone shows the same hours | 6.1.2 | Hours move for an archer abroad |
| 24 | Keyboard only: pick, book and close. axe finds no fault. The words for a cell are read out | 6.7 | Archers who cannot use the page |
| 25 | No sideways scroll or cut text at the 7 widths in the design, in light and dark. Bars are at least 4 px wide at 360 px | 6.7 | A broken phone layout |
| 26 | The week shows within 5 s on a slowed connection (1.6 Mbit/s, 150 ms), with a fake Picktime as slow as the real one | 6.7 | A page that is too heavy |
| 27 | The real host and the fake Picktime: read the week, book two hours, and see them booked | 6.1, 6.4 | The page and the API disagree on the contract |
| 28 | Dragging, tapping and the keyboard pick and unpick. A swipe scrolls and picks nothing. A booked, past or unloaded hour cannot be picked | 6.3.1, 6.3.2 | Picks that nobody wanted, or a page that does not scroll |
| 29 | The × removes one run, and **Clear** removes every pick. Booked hours do not change | 6.3.5 | The wrong pick removed |
| 30 | A past hour looks past, not booked, from the minute it starts | 6.1.3 | Today looks full |
| 31 | A pick in one view shows in the other | 6.1.8 | Two different sets of picks |
| 32 | An hour that has started shows its own words. A name of 51 characters cannot be typed | 6.2.2, 6.8 | The archer is told to try again when that cannot work |
| 33 | A caller that stops ends the read of a day, unless another caller is waiting for that day | 6.7 | Reads that nobody wants, or a waiting archer's read cut off |
| 34 | A booking carries on to its end and is logged when the caller stops | 6.8 | An hour booked on Picktime with no line in the log |
| 36 | The limits count the second-to-last entry of the original `X-Forwarded-For`, without its port, and ignore false entries before it. A request with its own `Headers` entry, in any letter case, gets 400. Requests with no usable address share one count | 6.7 | A visitor passes the limit with a false address, or everyone is counted as Azure's proxy |

After the first deployment, by hand:

| # | Check | Spec |
| --- | --- | --- |
| A | The first visit after 30 minutes without use, timed 5 times, and a normal visit, timed 5 times. Each normal visit starts more than 45 seconds after the last read, so that it does not get the shared copy. Done with the bare version on 23 December 2026, from a computer and not on 4G. First visits took 5.3 to 11.4 seconds, and normal visits took 2.5 to 3.7 seconds. Done again with the full app on 30 December 2026, from a computer: 6.1 to 7.3 seconds, and 2.6 to 3.6 seconds | 6.7 |
| B | Which request header, the original `X-Forwarded-For` value, or the connection holds the visitor's address, and that a visitor cannot forge it. Done on 23 December 2026, with a temporary function that is now removed. Section 6 holds the result | 6.7 |
| C | The free hours match Picktime's own page, for 8 half-targets on 8 days. Done on 31 December 2026 with the live app: no difference | 9 |
| D | One real booking by the owner, its email, and its line in the log. The owner then cancels it from the email. Done on 31 December 2026: the log line says Booked, the logs hold no personal details, and the cancelled hour is free again | 9 |
| E | The owner and their friend each book from their own phone, one of them in iPhone Safari. One of them also times a first visit and a normal visit on 4G | 6.7, 9 |
| F | Cost analysis in the portal shows £0 one week after the bare version goes online, and again one month after the full app does | 6.7, 9 |

---

## 8. Infrastructure and deployment

### 8.1 Resources and cost

One resource group, in West Europe. The Static Web App's API is in East US 2: Static Web Apps offer only Central US, East US 2, West US 2, West Europe and East Asia, and West Europe did not accept new customers on 22 December 2026. East US 2 is the nearest open region, about 82 ms from UK South against 11 ms for West Europe, in Microsoft's published round-trip times. The page itself is served from near each visitor. All are created by the owner in the portal. For the Static Web App, the deployment source is **Other**. The **GitHub** choice adds a workflow of its own, which would also put every pull request online.

| Resource | Plan | Free allowance | Expected use |
| --- | --- | --- | --- |
| Azure Static Web App | Free | 100 GB of traffic a month, 250 MB for one copy of the site, 10 apps in a subscription. Over 100 GB, the site stops. It is not billed. | Under 1 GB: about 0.5 MB for a first visit, and 2,000 visits a month |
| The API: the Static Web App's own Functions | Included in the Free plan, on Consumption hosting | 1 million calls and 400,000 GB-seconds a month, for all Function Apps in the subscription together | About 7,000 calls and 55,500 GB-seconds (14%) |
| A budget in Cost Management, on the subscription | Part of the Azure account | Microsoft's pages show no price for it. The portal is checked when it is made. | One budget of £1 a month, which sends an email |
| Application Insights, with its Log Analytics workspace | Pay as you go | 5 GB a month for the whole billing account, so it is shared with the owner's other projects. Kept 90 days at no charge | Up to about 1.3 GB if the API never sleeps, at about 30 KB a minute, measured on 23 December 2026. Most of it is Azure's own metrics. A daily cap of 0.05 GB, set on both, limits it to about 1.6 GB a month |
| GitHub repository and Actions | Free | Test time on GitHub's standard machines is free for a public repository. 500 MB of stored builds and reports, shared by all the owner's repositories. | About 10 to 15 minutes for each run of the tests |

* Application Insights is turned on from the Static Web App's **Application Insights** page. Microsoft's monitoring page says that this makes it in the Static Web App's resource group. Azure puts its workspace in a default resource group outside this project. So the owner makes a workspace named `log-pick-a-target` in this project's resource group, in East US 2 like Application Insights, and points Application Insights at it. Then the project's logs are deleted with the resource group, and the workspace's daily cap affects no other project.
* **Whether the API can be billed is not clear.** Microsoft's pages for the Free plan list no charge for it. The pricing page says that such APIs run "at Azure Functions Consumption plan rates". So this plan treats it as billable above the allowance: $0.20 for each million calls, and $0.000016 for each GB-second.
* The API's expected use is 2,000 visits with 3 reads each of 5 seconds, and 1,000 booked hours of 7 seconds, all at the largest memory size that is billed (1.5 GB). Ten times that use would cost about $2.50 a month.
* The API is charged only while a call runs. It has no server that is paid for by the hour. Nobody chooses a server size, so none can be chosen by mistake.
* The budget sends an email. It does not stop the spending, and its figures can be a day old. To stop all cost, delete the resource group.
* The allowances for Azure were checked in Microsoft's documentation on 21 December 2026. The visits and sizes are estimates.
* GitHub's allowance was checked in its documentation on 21 December 2026. If the repository becomes private again, its tests use $12 of free time a month, which is 2,000 minutes on a standard Linux machine.
* No storage account, database, domain or paid plan. The address is the free `azurestaticapps.net` one.

### 8.2 CI and deployment

| Job | When | What it does |
| --- | --- | --- |
| `checks` | Every pull request, and every push to `main` | Type check, lint, format, tests and build, for the page and the API |
| `e2e` | The same | The browser tests, on the build from `checks` |
| `deploy` | A push to `main`, after both pass | Sends the tested build to Azure. It does not build again |

* The full app is built on a release branch, `release/booking-page`, and goes to `main` in one merge. Otherwise each finished part would go live by itself, and booking would be online before the page.
* The deploy step is Microsoft's `Azure/static-web-apps-deploy` action, pinned to a commit.
* To go back to an older version, revert the commit through a pull request. The release itself cannot be undone in this way: the bare version has no `e2e` job, and `main` requires that job. A fault in the full app is corrected with a new pull request.
* To stop all booking at once, the owner deletes `Picktime__ScanToken` in the portal. The API then does not start, and the page says that Picktime isn't answering, with a link to it.
* To replace the token, the owner changes the setting in the portal. No code change is needed.

---

## 9. Risks

| # | Risk | Likelihood | Mitigation |
| --- | --- | --- | --- |
| 1 | **The first visit after a quiet time is slow.** Azure stops the API when nobody uses it. Users of this service have reported 12 to 30 seconds for the next request, and one said in January 2026 that it had improved. | Accepted | Check A measured it, and the owner chose a longer time for this visit on 23 December 2026 (spec section 6.7). The API is not compiled ahead of time: that speeds up only our own code, and saved about 0.2 seconds in a local test. Most of the start is Azure's own. A separate Function App would have a storage cost, and would sleep too. |
| 2 | The shared reads and the fair-use count are held by each copy of the app. If Azure runs two copies, or stops the app, the count can pass 30 and Picktime can get a second set of reads. | Low at club size | Accepted. An exact count needs paid storage. |
| 3 | Azure may not pass on the visitor's address, or a visitor may be able to forge it. | Settled | Check B found the address, and false ones did not change it (section 6). |
| 4 | Archers on the same connection, such as the club's Wi-Fi or a phone network, share the 30 hours. | Low | Accepted in the spec. The log shows if it happens. |
| 5 | Picktime changes its calls, turns on a captcha, or blocks the app. | Low | The page says that it is not answering, and links to Picktime. The log shows why. |
| 6 | The token stops working. | Low | The log shows it. The owner replaces it in the portal. |
| 7 | Azure's Free plan has no uptime promise. | Low | Archers can always use Picktime itself. |
| 8 | Someone attacks the API with a flood of calls, and the use goes above the free allowance. | Low | The limits on bookings and fresh reads, the shared copy, and the budget email. Azure offers no hard spending cap on a pay-as-you-go subscription. |
| 9 | Safari on a real iPhone differs from WebKit in the tests. | Medium | Check E, before the app is shared. |
| 10 | Until the full app was on `main`, the bare version read Picktime 64 times on each load. | Settled | The full app replaced it, with the shared copy and the limits. |
