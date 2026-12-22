using System.Diagnostics;
using Microsoft.Extensions.Logging;
using PickATarget.Services.Exceptions;
using PickATarget.Services.Responses;

namespace PickATarget.Services;

/// <summary>
/// Reads today and the next 7 days from Picktime: 8 half-targets on 8 days, 64 reads (spec section 6.1).
/// </summary>
public sealed partial class WeekReader
{
    /// <summary>
    /// Spec section 6.1 rule 1: today and the next 7 days.
    /// </summary>
    public const int DaysShown = 8;

    /// <summary>
    /// Plan section 4.1: the whole week has 20 seconds.
    /// </summary>
    public static readonly TimeSpan WeekTimeout = TimeSpan.FromSeconds(20);

    private readonly PicktimeClient _picktime;
    private readonly LondonClock _londonClock;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<WeekReader> _logger;

    public WeekReader(PicktimeClient picktime, LondonClock londonClock, TimeProvider timeProvider, ILogger<WeekReader> logger)
    {
        ArgumentNullException.ThrowIfNull(picktime);
        ArgumentNullException.ThrowIfNull(londonClock);
        ArgumentNullException.ThrowIfNull(timeProvider);
        ArgumentNullException.ThrowIfNull(logger);

        _picktime = picktime;
        _londonClock = londonClock;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    /// <summary>
    /// Reads the week. A day that cannot be read is returned as not loaded. When the caller stops, the reads stop.
    /// </summary>
    public async Task<WeekResponse> ReadWeekAsync(CancellationToken ct)
    {
        var startedAt = _timeProvider.GetTimestamp();
        var today = _londonClock.Today();

        using var weekTimeout = new CancellationTokenSource(WeekTimeout, _timeProvider);
        using var weekToken = CancellationTokenSource.CreateLinkedTokenSource(ct, weekTimeout.Token);

        var dayReads = Enumerable.Range(0, DaysShown)
            .Select(offset => ReadDayAsync(today.AddDays(offset), weekToken.Token, ct));

        var days = await Task.WhenAll(dayReads);

        LogWeekRead(days, _timeProvider.GetElapsedTime(startedAt));

        return new WeekResponse([.. days.Select(day => day.Response)]);
    }

    private async Task<DayRead> ReadDayAsync(DateOnly date, CancellationToken weekToken, CancellationToken callerToken)
    {
        var halfTargetReads = Club.HalfTargets
            .Select(halfTarget => ReadHalfTargetAsync(halfTarget, date, weekToken, callerToken));

        var results = await Task.WhenAll(halfTargetReads);

        // Spec section 6.1 rule 6: one half-target that cannot be read makes the whole day not loaded.
        var firstFailure = results.FirstOrDefault(result => result.FailureReason is not null);
        if (firstFailure is not null)
        {
            return new DayRead(new DayResponse(date, Loaded: false, Free: null), firstFailure.FailureReason);
        }

        // No read failed, so every result has its free hours.
        var free = results.ToDictionary(result => result.HalfTarget.Name, result => result.FreeHours ?? []);

        return new DayRead(new DayResponse(date, Loaded: true, free), FailureReason: null);
    }

    private async Task<HalfTargetRead> ReadHalfTargetAsync(
        HalfTarget halfTarget,
        DateOnly date,
        CancellationToken weekToken,
        CancellationToken callerToken)
    {
        try
        {
            var freeHours = await _picktime.ReadFreeHoursAsync(halfTarget, date, weekToken);

            return new HalfTargetRead(halfTarget, freeHours, FailureReason: null);
        }
        catch (PicktimeReadException exception)
        {
            return new HalfTargetRead(halfTarget, FreeHours: null, exception.Message);
        }
        catch (OperationCanceledException) when (!callerToken.IsCancellationRequested)
        {
            // Plan section 4.1: the days still being read when the 20 seconds end are not loaded.
            return new HalfTargetRead(halfTarget, FreeHours: null, $"{halfTarget.Name} on {date:yyyy-MM-dd}: the week's 20 seconds ended");
        }
    }

    /// <summary>
    /// One line for each week read. The reasons are written by this app, and hold no personal details.
    /// </summary>
    private void LogWeekRead(IReadOnlyList<DayRead> days, TimeSpan elapsed)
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

    private sealed record DayRead(DayResponse Response, string? FailureReason);

    private sealed record HalfTargetRead(HalfTarget HalfTarget, IReadOnlyList<int>? FreeHours, string? FailureReason);
}
