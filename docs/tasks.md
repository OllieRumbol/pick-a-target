# Pick a Target: Tasks

> **What this document is for:** It answers *what do we do next?* It splits the approved design into small, verifiable steps and tracks progress against them.

Last updated: 2027-01-01

"Test 5" means row 5 of the test table in plan 7.2. "Check A" means row A of the hand checks below it.

No task makes a real booking, except T18 and T19, where the owner makes it.

---

## Phase 1: A bare version online

Goal: a plain page on Azure shows the real free hours. We know that Azure can run this app free and fast enough, before the real page is built.

- [x] **T1: Create the repository**
  - Refs: plan 6 (Repository), plan 8.1
  - Depends on: —
  - Done when:
    - Plan 8.1 states the GitHub Actions allowance.
    - A public repository `pick-a-target` exists on GitHub, with a `README.md` and a `.gitignore` that ignores `local.settings.json`.
    - The approved spec, plan, tasks and design are on `main`, through one pull request.
    - "Automatically delete head branches" and Dependabot alerts are on.
    - A ruleset protects `main`: a pull request is required, and force pushes and deletion are blocked, with no bypass.
  - Verify: `gh repo view --json visibility,deleteBranchOnMerge,defaultBranchRef` and `gh api repos/{owner}/{repo}/rulesets`
  - Notes:
    - The first commit went straight to `main`, because an empty repository cannot take a pull request.
    - Evidence: pull request #1.

- [x] **T2: Read the week from Picktime in the API**
  - Refs: spec 5.1, 5.4, 6.1 rules 1 to 6, 6.8 (midnight, clocks); plan 2, 3.1, 3.2, 3.3 (Read the week), 4.1
  - Depends on: T1
  - Done when:
    - The solution, the two API projects and the two test projects exist, as plan 3.1 shows.
    - `GET /api/week` returns the 8 days in the form in plan 3.3. It has no `fresh` and no shared copy yet.
    - The app does not start without `Picktime__BaseUrl`.
    - An unexpected error returns Problem Details with a general message.
    - Tests 1, 5, 6 and 9 pass.
  - Verify: `dotnet test`
  - Notes:
    - Internal change (plan 3.2, updated): the one more try is a 2-try loop in `PicktimeClient`. The read client has no retry handler: the standard one tries 3 more times with waits, and not on `status: false` or a body that cannot be read.
    - For T7: one `PicktimeClient` singleton holds the limit of 16 reads for the whole app. The 5 s of a read start when it gets a slot.
    - Carried to T5: the API sends neither `X-Robots-Tag: noindex, nofollow` nor `Cache-Control: no-store` (plan 6). The HTTP client logs 256 lines for each week, so filter `System.Net.Http.HttpClient` to Warning before every line goes to Application Insights.
    - Carried to T5: the telemetry setup in plan 3.2 is not copied yet, only sampling off in `host.json`. ASP.NET Core integration is not proven in the Static Web App's own Functions. The fallback is the built-in `HttpRequestData` model.
    - Evidence: pull request #2.

- [x] **T3: Make a bare page and a fake Picktime**
  - Refs: plan 1.1, 2, 3.1, 7.1
  - Depends on: T2
  - Done when:
    - The Vite, React and TypeScript project exists, with lint, format, type check and unit tests.
    - The page lists the free hours of each day as plain text, or says that Picktime is not answering.
    - The fake Picktime answers both calls in spec 5, with free, taken, refused and slow answers.
    - One command starts the page, the API and the fake Picktime on a new clone, with the example settings file. The README gives it.
  - Verify: `npm run check` and `npm run build` in `src/web`
  - Notes:
    - The bare page does not follow the design. Phase 3 replaces it. Its status line has `role="status"`, and each day takes its name from its heading (design review). Evidence: pull request #3.
    - For T10 and test 27: the ports are 5173 (page), 7071 (API) and 7072 (fake). The fake keeps its bookings until it stops, refuses any token but the example's, and leaves out started hours and one hour in four. `npm run start:slow` makes it as slow as Picktime.
    - `npm start` copies `local.settings.example.json` when there is no `local.settings.json`, and never replaces one. `concurrently` stops the three parts together.
    - TypeScript stays on 6.0, because typescript-eslint supports only below 6.1. MSW 3 names its option `onUnhandledFrame`. Prettier takes the root `.editorconfig`, so TypeScript has 4 spaces.
    - Carried to T4: CI runs `npm ci`, `npm run check` and `npm run build` in `src/web`, with Node from `src/web/.nvmrc`. Carried to T10: the portfolio's Playwright and axe setup.

- [x] **T4: Test every pull request, and deploy `main`**
  - Refs: plan 6 (Page headers, Search engines, Repository, Dependencies), 8.2; spec 6.7 (Access)
  - Depends on: T3
  - Done when:
    - The `checks` job runs on every pull request and every push to `main`. It fails on a known high vulnerability.
    - The `deploy` job runs on a push to `main` only, and sends the build that was tested. A pull request never deploys.
    - `staticwebapp.config.json` sets the .NET version and the response headers in plan 6.
    - `checks` must pass before a merge into `main`. A second ruleset gives `release/` branches the same protection, but lets a finished one be deleted.
  - Verify: `gh run list --limit 1` shows that `checks` passed on the pull request
  - Notes:
    - Plan 8.2: until T10 adds `e2e`, `deploy` waits for `checks` only. The owner accepted this until T10 (2026-12-22).
    - `deploy` skips itself until T5 adds `AZURE_STATIC_WEB_APPS_API_TOKEN`. Only its token check step and the deploy step get the token.
    - The rulesets "Protect main" and "Protect release branches" require `checks` from GitHub Actions. Keep the job name.
    - Carried to T5: the API's own `X-Robots-Tag` and `Cache-Control`. Carried to T10: add `e2e` to `deploy`'s `needs`, and copy `local.settings.example.json` before CI starts the API host.
    - Evidence: pull request #5

- [x] **T5: Create the Azure resources and deploy the bare version**
  - Refs: plan 2, 3.2, 5, 6, 7.2 (test 35, check B), 8.1, 8.2, 9 (risk 10); spec 6.7 (Cost, Access, Fault finding)
  - Depends on: T4
  - Done when:
    - The owner has made the resource group, the £1 budget, the Static Web App (Free) and Application Insights in the portal, one part at a time. The deployment source is **Other**.
    - Application Insights is turned on from the Static Web App's page. Plan 8.1 records where its workspace is.
    - The owner has set `Picktime__BaseUrl` in Azure, and added both GitHub secrets in plan 2 before the merge.
    - The daily cap of 0.05 GB is on both Application Insights and its workspace.
    - The bare page is online, and shows the same free hours as Picktime for one day.
    - The page and the API both send `X-Robots-Tag: noindex, nofollow`. Both API answers send `Cache-Control: no-store`.
    - The first deploy's log hides the site's address (plan 6).
    - Plan 2 names the setting that Azure added for Application Insights.
    - The worker sends its logs as plan 3.2 says. A log line for a week read shows in Application Insights, with each field in plan 5 as its own value. The HTTP client logs only warnings (plan 5).
    - The temporary function for check B is online, and test 35 passes.
  - Verify: the owner runs `az login`. Then `az staticwebapp show` gives the Free plan, and `curl -s -D - -o /dev/null` on the page and on `/api/week` shows the headers. The owner checks the budget, both daily caps and the log line in the portal
  - Notes:
    - Approved plan changes: 6 (`nosniff` on every API answer), 7.2 (test 35, check B) and 8.1 (East US 2, the workspace, the log size). T6's item on plan 6 now allows the connection too.
    - One worker middleware sets the plan 6 headers on every API answer. It runs before the error middleware, so that the error answer has them too.
    - Carried to T6: Azure adds its own access tokens to each request, so never return every header. Online, no header held the caller's own address, so check `connectionAddress` first. Then remove `HeadersFunction` and its test.
    - Carried to T6: Azure's own logs are about 30 KB for each minute the API is awake, or 43 MB in a day without sleep. The cap is 50 MB. Compare a normal day with the cap at the cost check.
    - Evidence: pull requests #6, #7 and #8.

- [x] **T6: Measure the bare version, and decide**
  - Refs: spec 6.7 (Speed, Fair use); plan 7.2 (checks A, B and F), 9 (risks 1 and 3)
  - Depends on: T5
  - Done when:
    - Check A is done, and the 10 times are in the pull request.
    - Check B is done, and the temporary function is removed.
    - Plan 6 says which header, or the connection, holds the address, whether it has a port, and how a false one is refused.
    - The owner has decided what to do if the first visit takes more than 5 seconds. The spec or plan records the decision.
    - Cost analysis shows £0, one week after T5.
  - Verify: the owner reads the 10 times and the cost page
  - Notes:
    - Check B is done. Plan 6 holds the result. It was measured from one internet connection, over IPv4. The site does not answer over IPv6.
    - Check A is done. Plan 7.2 holds the result, and plan 9 (risk 1) holds the owner's decision. The logs showed that the API slept before each first visit. It sleeps after 20 to 25 minutes without use.
    - Check F is £0 for the first week. The logs were 9.5 MB on the busiest day and 0.8 MB or less on each other day. The cap is 50 MB a day. Only the bare version was online then, so compare again after T18.
    - For T20: check F is due again, one month after T17.
    - Evidence: pull requests #9, #10 and #25.

---

## Phase 2: The API

Goal: the API can share reads, book one hour safely, and refuse too much use.

Base branch: `release/booking-page`

- [x] **T7: Share the week between archers**
  - Refs: spec 6.4 rule 4, 6.7 (Freshness, Load on Picktime); plan 3.3 (`fresh`), 3.5 (Sharing the reads, Fresh days, Fresh reads), 6 (Visitor's address)
  - Depends on: T5, and check B from T6
  - Done when:
    - The branch `release/booking-page` exists on GitHub, made from `main`.
    - Archers in the same 45 seconds share one set of reads. A failed day is not kept.
    - `fresh` always starts a new read, and has its limit.
    - Tests 7, 8, 8a and 33 pass, and test 36 passes for fresh reads.
  - Verify: `dotnet test`
  - Notes:
    - Approved plan change: 3.3 (a call with `fresh` and any body gets 400). Internal: 4.1 (the 20 seconds count for each day).
    - For T8: `VisitorAddress.Read` gives the address. `VisitorAddress.CanBeForged` refuses any body, so a booking needs its own check of the body.
    - For T8: the bookings need a `FairUseLimit` of their own. The one registered now counts only the fresh reads.
    - The limits count a full IPv6 address. The live site has no IPv6 address (2026-12-23). If Azure adds one, count its first 64 bits.
    - Evidence: pull request #11.

- [x] **T8: Book one hour, with its limit**
  - Refs: spec 5.2, 5.3, 6.4 rule 3, 6.5, 6.7 (Privacy, Security, Fair use, Fault finding); plan 2, 3.3 (Book one hour), 3.5 (Fair-use count), 4.2, 5, 6
  - Depends on: T7
  - Done when:
    - `POST /api/bookings` returns each answer in plan 3.3 and 4.2.
    - A booking is never sent to Picktime twice.
    - The app does not start without a token.
    - Each booking writes one log line with the fields in plan 5, and no personal details.
    - The README holds the saved query for failed bookings, and how to replace the token.
    - Tests 2, 3, 4, 10, 11, 12, 13 and 34 pass, and test 36 passes for bookings.
  - Verify: `dotnet test`
  - Notes:
    - Approved plan change: 2 (spaces and line breaks at the ends of the token are removed). Internal: 3.2, 4.2 (any other status, such as a redirect, is Not known), 5.
    - For T15: the API does not trim the names or the email. A space round the email gets 400. The page must trim them before it sends them.
    - For T15: a day that has gone also gets `reason: started`, for a page that stays open past midnight.
    - For T18: Picktime's answers were checked against the fake Picktime only. Compare the log line of the real booking.
    - Evidence: pull request #12.

---

## Phase 3: The page

Goal: an archer can do everything in the design, against the fake Picktime.

Base branch: `release/booking-page`

- [x] **T9: Write the picking rules**
  - Refs: spec 6.3, 6.6; design 6; plan 3.1 (`src/booking`)
  - Depends on: T7
  - Done when:
    - Plain TypeScript functions choose the half-target, join hours into runs, add hours by day and time, and find more than 3 hours in a row.
    - Tests 14, 15 and 16 pass.
  - Verify: `npm run check` in `src/web`
  - Notes:
    - For T11: the rules take the date and the hour in London (`LondonHour`), and do not read the device's clock. T11 makes that value.
    - For T13: the rules never change the picks they get. T13 adds and removes them, and writes the warning for the day that `findDayOverLimit` gives.
    - For T14: `addHours` gives one result for each day: not loaded, added, full and past. T14 writes the message from it.
    - For T13 to T16: `src/test/exampleWeek.ts` is the mock-up's week. The mock-up still offers **Any** as **Your target**, but the page does not. Do not copy it.
    - Evidence: pull request #13.

- [x] **T10: Build the page frame and your details**
  - Refs: spec 6.2, 6.7 (Privacy, Appearance); design 4, 7 (Your saved details), 8, 9; plan 3.3 (Saved in the browser), 3.5 (Fonts, Styling), 7.1, 8.2
  - Depends on: T7
  - Done when:
    - The band, the details, the cards and the Book bar match the design in light and dark. The fonts come from the site itself.
    - Saved details fill in on the next visit, and **Forget me** clears them. The page works when saving is refused.
    - The `e2e` job runs the browser tests on every pull request, as plan 7.1 says. Both rulesets require it.
    - Test 22 passes, except its part about saving after a booking.
  - Verify: `npm run check` and `npm run e2e` in `src/web`
  - Notes:
    - For T11 and T12: `FreeHoursList` is temporary plain text, and the grids replace it. Day view shows only today until T12. No card shows while the week loads.
    - For T11 to T15: browser tests import `test` from `e2e/pageTest.ts`, which fixes the clock and answers `/api/week` with the example week. `findLayoutFaults` checks a page for layout faults.
    - For T13: raise `scroll-padding-bottom` in `global.css` when the picks make the Book bar higher. For T15: trim the details, then call `saveDetails`. When it returns false, the page must not say "saved".
    - For T16: the `e2e` job does not start the API host yet. Test 27 needs it, with Azure Functions Core Tools and a copy of `local.settings.example.json`.
    - Evidence: pull request #14.

- [x] **T11: Show the week**
  - Refs: spec 6.1, 6.7 (Speed, Phones, Accessibility); design 5 (Week view, The key), 7 (While it loads), 9; plan 3.5 (Refresh), 4.3
  - Depends on: T10
  - Done when:
    - Week view and its key match the design at its 7 widths, in light and dark.
    - Loading, Picktime down and one day missing match the design. A failed later read keeps the old week on screen.
    - Tests 21, 23, 26 and 30 pass. Test 25 passes for week view.
  - Verify: `npm run check` and `npm run e2e` in `src/web`
  - Notes:
    - For T12: a day heading already opens its day (`openDay` in `BookingPage.tsx`). Day view still needs the day grid, the day buttons, the loading state, and **Try again** for a day that did not load.
    - For T13: a free hour is a button that does nothing yet. Add the picks in `HourCell`. `hourState` says what an hour shows. Raise `scroll-padding-bottom` when picks make the Book bar higher.
    - For T15: `useWeek` keeps the old week when a later read fails. Compare the picks with the new week after each read. `useLondonHour` gives the hour in London.
    - The owner approved three differences from the mock-up, in design sections 5 and 7: "Open Tue 22" and "past" for screen readers, and day headings that stay in view.
    - Evidence: pull request #15.

- [x] **T12: Show one day**
  - Refs: spec 6.1 rule 8; design 5 (Day view, The key), 7 (While it loads), 9
  - Depends on: T11
  - Done when:
    - Day view, its day buttons and the **Day** and **Week** switch match the design at its 7 widths, in light and dark.
    - Pressing a day heading in week view opens that day.
    - Loading, and a day that did not load with **Try again**, match the design in day view.
    - Test 25 passes for day view.
  - Verify: `npm run check` and `npm run e2e` in `src/web`
  - Notes:
    - For T13: a free half-target in day view is a button that does nothing yet. Add the picks in `TargetCell`. The names 1a to 4b stay at the top of the screen, so the scroll padding matters in both views.
    - For T13, from the design review: at 360 px an "a" square is only 25 px wide, so a tap can miss it. Look at a wider area for the tap that keeps the look.
    - For T13 to T16: `e2e/weekStates.ts` opens each state of the page, and holds the design's widths and themes.
    - Four approved differences from the mock-up are in design sections 5, 7 and 8.
    - Evidence: pull request #16

- [x] **T13: Pick hours in the grid**
  - Refs: spec 6.3; design 6 (In the grid, Your picks in the Book bar, The club's 3-hour limit)
  - Depends on: T9, T12
  - Done when:
    - Dragging with a mouse, tapping with a finger and using the keyboard all pick and unpick. The page still scrolls by touch.
    - Picks are the same in both views.
    - The Book bar shows the chips, **Clear**, the count and the 3-hour warning.
    - Tests 28, 29 and 31 pass.
  - Verify: `npm run check` and `npm run e2e` in `src/web`
  - Notes:
    - Six approved differences from the mock-up are in design sections 5 and 6.
    - For T14 and T15: `BookingPage` holds `picks`, one list for both views. The chips, **Clear** and the warning follow from it.
    - For T14 and T15: `scroll-margin-bottom` in `global.css` keeps controls clear of the Book bar. Raise it if the bar gets higher.
    - For T15: **Book** is on when there are picks, but it books nothing yet.
    - Evidence: pull request #17

- [x] **T14: Add hours by day and time**
  - Refs: spec 6.3, 6.6; design 6 (With "Add hours by day and time")
  - Depends on: T13
  - Done when:
    - The card matches the design at its 7 widths.
    - The picking and the warning in the first six rows of spec 6.6 work in the browser, with the messages in the design.
  - Verify: `npm run check` and `npm run e2e` in `src/web`
  - Notes:
    - Two approved differences from the mock-up are in design section 6.
    - For T15: **Done** clears the picks. `clearPicks` in `BookingPage` does that, and also empties the card's message.
    - For later browser tests: the grid is lower on the page now, so a drag needs a window 1200 px high.
    - Outside this task, at the owner's request: an hour that has passed is a small dash in both views (design section 5).
    - Evidence: pull request #18

- [x] **T15: Book the picks**
  - Refs: spec 6.1 rule 7, 6.2 rules 2 and 3, 6.4, 6.5, 6.8; design 7; plan 3.3 (Book one hour), 3.5 (One hour in each booking call), 4.2, 4.3
  - Depends on: T8, T14
  - Done when:
    - Missing or wrong details book nothing, and show what to fix.
    - The pop-up shows each hour's result as it arrives, and every ending in the design. The fair-use words show for a 429.
    - **Done** clears the picks and shows the new bookings.
    - Coming back after a minute reads again, and names each pick that has gone.
    - Details are remembered after a booking, as spec 6.2 rule 3 says.
    - Tests 17, 18, 19, 20, 22 and 32 pass.
  - Verify: `npm run check` and `npm run e2e` in `src/web`
  - Notes:
    - Seven approved differences from the mock-up are in design section 7.
    - For T16: `fakeApi` in `e2e/booking.spec.ts` is a stateful week and booking API for browser tests.
    - For T16: a new, longer message in the Book bar needs more room in `global.css` (`--bar-space`).
    - Evidence: pull request #24

- [x] **T16: Check the whole app together**
  - Refs: spec 6.6, 6.7 (Accessibility, Browsers); plan 2, 7.1, 7.2
  - Depends on: T15
  - Done when:
    - Tests 24 and 27 pass, in CI too, and every other test in plan 7.2 still passes.
    - Each picture in the design has been compared with the built page, and each difference is listed for the owner.
    - The owner has signed off the look.
  - Verify: `dotnet test`, then `npm run check` and `npm run e2e` in `src/web`
  - Notes:
    - Approved changes to the design are in design sections 5, 6, 7 and 9. Three are new behaviour: Enter books, lost hours in a row join in the message, and a block picked in week view stays on one half-target.
    - Plan section 7.1 changed: CI installs Azure Functions Core Tools from Microsoft's release, not from npm. The npm package cannot unpack on Node 26.1 or later.
    - The browser tests start the API and the fake Picktime on the same ports as `npm start`, so stop `npm start` first.
    - For T17: `ci.yml` pins Core Tools 4.17.0 and its checksum by hand. Dependabot does not update them.
    - Evidence: pull request #26

---

## Phase 4: Go live

Goal: the owner and their friend book with it.

- [x] **T17: Put the full app online**
  - Refs: plan 2, 6 (Dependencies), 7.2 (check A), 8.2; spec 4, 5.3, 6.7 (Speed); design, introduction
  - Depends on: T6, T16
  - Order of work:
    1. A pull request into `release/booking-page` holds `dependabot.yml` and the corrected documents.
    2. The owner adds the token in the portal.
    3. The owner merges the release pull request into `main`, with a merge commit.
    4. The owner turns on Dependabot security updates and grouped security updates.
    5. A small pull request into `main` records check A and ticks this task.
  - Done when:
    - The owner has added the token in the portal, before the merge. A query that returns only the names of the settings shows it.
    - `release/booking-page` is merged into `main`, and the live site shows the full page.
    - `dependabot.yml` is on `main`, and Dependabot security updates are on.
    - The spec, the plan, the design and the README are true for the full app.
    - Check A is done again on the full app, and meets the speed in spec 6.7. Nothing merges into `main` during the check.
  - Verify:
    - `gh run view <id> --json jobs` shows that the step "Deploy to Azure Static Web Apps" ran and passed.
    - `/api/week` answers 200, and `POST /api/bookings` with the body `{}` answers 400. The bare version has no such call, and that body never reaches Picktime.
  - Notes:
    - Nobody except the owner books until T18 is ticked.
    - For T20: count the calls from the "Request starting" lines in `AppTraces`. `AppRequests` missed most of the calls that woke the API.
    - An open tab reads the week again when the owner comes back to it, and wakes the API. Close it before a timing check.
    - Evidence: pull requests #27, #28 and the one that ticks this task.

- [x] **T18: Compare with Picktime, and make one real booking**
  - Refs: spec 6.7 (Privacy), 9; plan 5, 7.2 (checks C and D)
  - Depends on: T17
  - Done when:
    - Check C shows no difference.
    - The owner has booked one hour, received its email, seen its log line, and cancelled it from the email.
    - Picktime's real answer gave the outcome that the fake Picktime's answer gives in the tests.
    - No table in Application Insights holds a name, an email, a visitor's address or the token, for the time of the booking.
  - Verify: the owner confirms each part of check D
  - Notes:
    - Evidence: pull request #33.
    - The owner booked three hours, not one: two to keep, and one to cancel.
    - For T19: Picktime took 6 to 8 seconds for each hour, so three hours can take more than 20 seconds.
    - For T20: a page load that the browser drops leaves rows in `AppExceptions`. They are not failures of the app.

- [ ] **T19: Try it on real phones, then share it**
  - Refs: spec 6.7 (Speed, Phones, Browsers), 9; plan 7.2 (check E)
  - Depends on: T18
  - Done when:
    - The owner and their friend have each booked from their own phone. One phone is an iPhone with Safari.
    - One of them has timed a first visit and a normal visit on 4G.
    - One press of **Book** has booked 3 sessions on 3 different days.
    - Each hour shown as Booked is on Picktime, and its email arrived.
    - Each problem they found is fixed, or is a new task.
    - The README is true, and says how to run, deploy and look after the app.
    - The owner has said who gets the link and when, and those people have it.
  - Verify: the owner confirms each item
  - Notes:
    - These are real bookings. The owner and their friend choose hours that they want, or cancel them. If neither has an iPhone, the owner asks another archer.
    - Checkpoint: the README now says how to deploy the app, keep it up to date and stop all booking. Check E is part done: the owner booked from their own phone (Android, Chrome, on 4G), the hour was booked on Picktime, its email arrived, and they cancelled it from the email. One press then booked 3 days in the week view, and 3 emails arrived. On 4G, the first visit took just under 5 seconds and a normal visit under 4 seconds. Still to do: the iPhone booking. After check E, the owner says who gets the link and when, and the Status section of the README must then be true.

- [ ] **T20: Check the first month's cost**
  - Refs: spec 6.7 (Cost), 9; plan 6 (Repository), 7.2 (check F), 8.1
  - Depends on: T19
  - Done when:
    - One month after T17, cost analysis shows £0 for the resource group.
    - The API's use is compared with the estimate in plan 8.1. The number of calls and their times come from Application Insights.
    - The size of the logs on the busiest day is compared with the daily cap in plan 8.1.
    - The About box of the repository is correct. The owner has decided if it shows the site's address, which plan 6 keeps out today.
  - Verify: the owner reads the cost page
  - Notes:
