using Microsoft.Extensions.Logging;
using PickATarget.Services.Responses;

namespace PickATarget.Services;

/// <summary>
/// Puts the week together: today and the next 7 days (spec section 6.1), from the reads that archers share.
/// </summary>
public sealed partial class WeekReader
{
    /// <summary>
    /// Spec section 6.1 rule 1: today and the next 7 days.
    /// </summary>
    public const int DaysShown = 8;

    private readonly SharedDays _sharedDays;
    private readonly LondonClock _londonClock;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<WeekReader> _logger;

    public WeekReader(SharedDays sharedDays, LondonClock londonClock, TimeProvider timeProvider, ILogger<WeekReader> logger)
    {
        ArgumentNullException.ThrowIfNull(sharedDays);
        ArgumentNullException.ThrowIfNull(londonClock);
        ArgumentNullException.ThrowIfNull(timeProvider);
        ArgumentNullException.ThrowIfNull(logger);

        _sharedDays = sharedDays;
        _londonClock = londonClock;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    /// <summary>
    /// Returns the week, from reads that started less than 45 seconds ago. A day in <paramref name="freshDays"/> is always
    /// read again, and one that is not in the week is ignored. A day that cannot be read is returned as not loaded.
    /// When the caller stops, the reads that nobody else waits for stop.
    /// </summary>
    public async Task<WeekResponse> ReadWeekAsync(IReadOnlySet<DateOnly> freshDays, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(freshDays);
        ct.ThrowIfCancellationRequested();

        var startedAt = _timeProvider.GetTimestamp();
        var today = _londonClock.Today();
        var dates = Enumerable.Range(0, DaysShown).Select(today.AddDays).ToArray();

        var joinedDays = _sharedDays.Join(dates, freshDays);
        try
        {
            // Not tied to this caller: when it stops while others wait, its reads go on, and still need their line.
            var logging = LogDaysReadHereAsync(joinedDays, startedAt);

            var days = await Task.WhenAll(joinedDays.Select(day => day.Read.Result)).WaitAsync(ct);
            await logging;

            return new WeekResponse([.. days.Select(day => day.Response)]);
        }
        finally
        {
            _sharedDays.Leave(joinedDays);
        }
    }

    /// <summary>
    /// Waits for the reads that this call started, and logs the ones that ended. The call that started a shared day logs it.
    /// </summary>
    private async Task LogDaysReadHereAsync(IReadOnlyList<JoinedDay> joinedDays, long startedAt)
    {
        var readsHere = joinedDays.Where(day => day.StartedHere).Select(day => day.Read.Result).ToArray();

        // A read that nobody waits for any more is stopped. It has no result, and is not an error here.
        Task allReads = Task.WhenAll(readsHere);
        await allReads.ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);

        var daysReadHere = new List<DayRead>();
        foreach (var read in readsHere.Where(read => read.IsCompletedSuccessfully))
        {
            daysReadHere.Add(await read);
        }

        if (daysReadHere.Count > 0)
        {
            LogWeekRead(daysReadHere, _timeProvider.GetElapsedTime(startedAt));
        }
    }

    /// <summary>
    /// One line for each week read. The reasons are written by this app, and hold no personal details.
    /// </summary>
    private void LogWeekRead(List<DayRead> days, TimeSpan elapsed)
    {
        var daysNotLoaded = days.Count(day => !day.Response.Loaded);
        var firstReason = days.Select(day => day.FailureReason).FirstOrDefault(reason => reason is not null);
        var elapsedMilliseconds = (long)elapsed.TotalMilliseconds;

        if (daysNotLoaded == 0)
        {
            LogWeekLoaded(days.Count, daysNotLoaded, elapsedMilliseconds);

            return;
        }

        LogWeekNotFullyLoaded(days.Count, daysNotLoaded, firstReason, elapsedMilliseconds);
    }

    // DaysNotLoaded is a placeholder even when it is 0, so that a log query can read it from every week line.
    [LoggerMessage(Level = LogLevel.Information, Message = "Read the week from Picktime. DaysRead={DaysRead} DaysNotLoaded={DaysNotLoaded} ElapsedMs={ElapsedMs}")]
    private partial void LogWeekLoaded(int daysRead, int daysNotLoaded, long elapsedMs);

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Read the week from Picktime. DaysRead={DaysRead} DaysNotLoaded={DaysNotLoaded} FirstReason={FirstReason} ElapsedMs={ElapsedMs}")]
    private partial void LogWeekNotFullyLoaded(int daysRead, int daysNotLoaded, string? firstReason, long elapsedMs);
}
