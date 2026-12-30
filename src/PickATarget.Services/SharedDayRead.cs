using System.Diagnostics.CodeAnalysis;

namespace PickATarget.Services;

/// <summary>
/// One read of one day that several callers can wait for. <see cref="SharedDays"/> starts, shares and stops it.
/// </summary>
[SuppressMessage(
    "Reliability",
    "CA1001:Types that own disposable fields should be disposable",
    Justification = "The token source has no timer, link or wait handle, so it holds nothing to free. A dispose could meet a caller that stops the read at the moment it ends.")]
public sealed class SharedDayRead
{
    private readonly CancellationTokenSource _stop = new();

    private readonly Lazy<Task<DayRead>> _result;

    internal SharedDayRead(DateOnly date, long startedAt, Func<SharedDayRead, Task<DayRead>> read)
    {
        Date = date;
        StartedAt = startedAt;

        // Lazy, so that the read starts outside the lock of SharedDays, and only once.
        _result = new Lazy<Task<DayRead>>(() => read(this));
    }

    public DateOnly Date { get; }

    /// <summary>
    /// The day's result. The first caller that asks for it starts the read.
    /// </summary>
    public Task<DayRead> Result => _result.Value;

    internal long StartedAt { get; }

    internal CancellationToken StopToken => _stop.Token;

    // Only read and changed inside the lock of SharedDays.
    internal int CallersWaiting { get; set; }

    // Only read and changed inside the lock of SharedDays.
    internal bool HasEnded { get; set; }

    internal void Stop()
    {
        _stop.Cancel();
    }
}
