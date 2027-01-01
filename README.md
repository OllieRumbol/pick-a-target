# Pick a Target

One page that shows every free indoor target at The High Weald Archery Club for the week, and books several sessions with one press.

It sits on top of [Picktime](https://www.picktime.com/thwac), the club's booking service. Picktime stays the only record of bookings.

## Status

The app is online, and is being tested before the club uses it. The week shows as a grid of target bars, and one day as a grid of half-targets. You can pick hours in both, or add several at once by day and time. One press on **Book** books every hour you picked, and shows each result.

## Run it on your computer

You need [Node.js](https://nodejs.org/) 26, the [.NET 10 SDK](https://dotnet.microsoft.com/download) and [Azure Functions Core Tools](https://learn.microsoft.com/azure/azure-functions/functions-run-local) 4.

On Windows, install the Core Tools with their installer, and not with npm. On Node.js 26.1 or later the npm package [cannot unpack its download](https://github.com/max-mapper/extract-zip/issues/154), and it does not report an error.

```
cd src/web
npm install
npm start
```

`npm start` starts three parts together:

| Part | Address |
| --- | --- |
| The page | http://localhost:5173/ |
| The API | http://localhost:7071/api/week |
| A fake Picktime | http://localhost:7072/ |

Press Ctrl+C to stop all three.

The API uses `src/PickATarget.Functions/local.settings.json`. On a new clone, `npm start` copies it from `local.settings.example.json`. The example points the API at the fake Picktime, so a local run cannot reach the real Picktime or make a real booking.

The fake Picktime:

* Leaves out each hour that has started, and about one hour in four as booked.
* Books a free hour, and leaves it out of the next read. A restart forgets the bookings.
* Answers "taken" for an hour that is not free.
* Refuses a booking whose token is not the one in the example settings.
* Answers at once. `npm run start:slow` makes it as slow as the real Picktime: 0.75 s for each read and 6.5 s for each booking.

## Test it

In `src/web`:

| Command | What it runs |
| --- | --- |
| `npm run check` | Lint, format, type check, and the tests that need no browser |
| `npm run e2e` | A build, then the browser tests in Chromium and WebKit. CI also runs them in Firefox |

Before the first `npm run e2e`, get the browsers with `npx playwright install chromium webkit`.

Most browser tests use a fixed week. One set starts the real API with the fake Picktime, so stop `npm start` first: both need the same ports. No test calls the real Picktime, whatever your `local.settings.json` holds.

## Deploy it

A merge into `main` puts the app online. There is no command to run.

1. Open a pull request. GitHub runs the `checks` and `e2e` jobs, and `main` accepts the merge only when both pass.
2. Merge it. GitHub runs both jobs again, and then the `deploy` job sends the result to Azure. This takes about 15 to 20 minutes.
3. Look at the run on the [Actions page](https://github.com/OllieRumbol/pick-a-target/actions). When it is green, open the app and check that the week loads.

To undo a change, revert it with a new pull request. This does not work for the release of the full app on 30 December 2026: correct a fault in that with a new change.

## Keep it up to date

Dependabot opens pull requests for new versions on Monday mornings, and for security fixes on any day. Read each one, and merge it when its checks pass. Each merge deploys.

Update these by hand, because Dependabot does not:

* The major versions of Node.js and .NET, with the packages that follow them. `.github/dependabot.yml` names those packages.
* TypeScript 6.1 or later, when typescript-eslint supports it.
* The version of Azure Functions Core Tools in `.github/workflows/ci.yml`.

## Stop all booking

Do this if the app books the wrong hours, for example. Archers can still book on Picktime.

1. In the Azure portal, open the Static Web App. Under **Settings**, select **Environment variables**.
2. Delete `Picktime__ScanToken`. Select **Apply**, then **Apply** again.
3. Open the app. It shows no hours, and says that Picktime isn't answering.

To start again, put the token back: see [Replace the Picktime token](#replace-the-picktime-token).

## See why bookings fail

Each booking writes one line to the log, with no name and no email.

1. In the Azure portal, open the app's Application Insights resource.
2. Select **Logs**, and change the mode to **KQL mode**.
3. Paste this query and select **Run**. It shows the last 7 days.

```kusto
traces
| where timestamp > ago(7d)
| where message startswith "Booking."
| extend Outcome = tostring(customDimensions.Outcome)
| where Outcome in ("NotBooked", "NotKnown")
| project
    timestamp,
    Date = format_datetime(todatetime(customDimensions.Date), "yyyy-MM-dd"),
    Hour = toint(customDimensions.Hour),
    Target = tostring(customDimensions.Target),
    Outcome,
    HttpStatus = toint(customDimensions.HttpStatus),
    Reason = tostring(customDimensions.Reason),
    ElapsedMs = tolong(customDimensions.ElapsedMs)
| order by timestamp desc
```

| Outcome | Meaning |
| --- | --- |
| `NotBooked` | Picktime refused the hour. `Reason` holds its message. |
| `NotKnown` | Picktime gave no clear answer, so the hour may be booked. Check it on Picktime. |

Many lines with "Auth token validation error" mean that the token must be replaced.

## Replace the Picktime token

Picktime's public booking page holds the token, and the API sends it with each booking. No code change is needed to replace it.

1. Open [the club's booking page](https://www.picktime.com/thwac), and view its source (Ctrl+U).
2. Search for `scanToken`. Copy the text between the two backticks after it, without the backticks.
3. In the Azure portal, open the Static Web App. Under **Settings**, select **Environment variables**.
4. Put the new text in `Picktime__ScanToken`. Select **Apply**, then **Apply** again.
5. After the next booking, run the query above. The booking must not be in it.

Do not put the token in the repository. A space or a line break at its ends does no harm. The API does not start when the setting is missing, has a space or a line break inside it, or holds a letter that is not ASCII, such as "é".
