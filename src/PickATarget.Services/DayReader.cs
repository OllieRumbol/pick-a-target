using PickATarget.Services.Exceptions;
using PickATarget.Services.Responses;

namespace PickATarget.Services;

/// <summary>
/// Reads one day from Picktime: 8 half-targets, 8 reads (spec section 6.1).
/// </summary>
public sealed class DayReader
{
    /// <summary>
    /// Plan section 4.1: the whole week has 20 seconds. Each day has them from the start of its own read.
    /// So a caller that joins a running read waits less than 20 seconds, and never more.
    /// </summary>
    public static readonly TimeSpan WeekTimeout = TimeSpan.FromSeconds(20);

    private readonly PicktimeClient _picktime;
    private readonly TimeProvider _timeProvider;

    public DayReader(PicktimeClient picktime, TimeProvider timeProvider)
    {
        ArgumentNullException.ThrowIfNull(picktime);
        ArgumentNullException.ThrowIfNull(timeProvider);

        _picktime = picktime;
        _timeProvider = timeProvider;
    }

    /// <summary>
    /// Reads the day. A day that cannot be read is returned as not loaded. When <paramref name="ct"/> stops, the reads stop.
    /// </summary>
    public async Task<DayRead> ReadDayAsync(DateOnly date, CancellationToken ct)
    {
        using var weekTimeout = new CancellationTokenSource(WeekTimeout, _timeProvider);
        using var weekToken = CancellationTokenSource.CreateLinkedTokenSource(ct, weekTimeout.Token);

        var halfTargetReads = Club.HalfTargets
            .Select(halfTarget => ReadHalfTargetAsync(halfTarget, date, weekToken.Token, ct));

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
        CancellationToken stopToken)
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
        catch (OperationCanceledException) when (!stopToken.IsCancellationRequested)
        {
            // Plan section 4.1: the days still being read when the 20 seconds end are not loaded.
            return new HalfTargetRead(halfTarget, FreeHours: null, $"{halfTarget.Name} on {date:yyyy-MM-dd}: the week's 20 seconds ended");
        }
    }

    private sealed record HalfTargetRead(HalfTarget HalfTarget, IReadOnlyList<int>? FreeHours, string? FailureReason);
}
