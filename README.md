# Pick a Target

One page that shows every free indoor target at The High Weald Archery Club for the week, and books several sessions with one press.

It sits on top of [Picktime](https://www.picktime.com/thwac), the club's booking service. Picktime stays the only record of bookings.

## Status

The design is approved. The bare page lists the free hours of the week as plain text. It does not book yet.

## Run it on your computer

You need [Node.js](https://nodejs.org/) 26, the [.NET 10 SDK](https://dotnet.microsoft.com/download) and [Azure Functions Core Tools](https://learn.microsoft.com/azure/azure-functions/functions-run-local) 4.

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

