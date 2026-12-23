using Microsoft.Extensions.Logging;

namespace PickATarget.Services;

/// <summary>
/// Counts what each visitor's address used in the last 10 minutes, in memory only (plan section 3.5).
/// The app has two, each with its own counts: <see cref="FreshReads"/> and <see cref="Bookings"/>.
/// </summary>
public sealed partial class FairUseLimit
{
    /// <summary>
    /// The registration key of the limit for fresh reads.
    /// </summary>
    public const string FreshReads = "FreshReads";

    /// <summary>
    /// The registration key of the limit for booked hours.
    /// </summary>
    public const string Bookings = "Bookings";

    public const int MaxUses = 30;

    public static readonly TimeSpan Window = TimeSpan.FromMinutes(10);

    private readonly TimeProvider _timeProvider;
    private readonly ILogger<FairUseLimit> _logger;
    private readonly Lock _lock = new();
    private readonly Dictionary<string, Queue<long>> _usesByAddress = [];

    public FairUseLimit(TimeProvider timeProvider, ILogger<FairUseLimit> logger)
    {
        ArgumentNullException.ThrowIfNull(timeProvider);
        ArgumentNullException.ThrowIfNull(logger);

        _timeProvider = timeProvider;
        _logger = logger;
    }

    /// <summary>
    /// Counts one use for the address and returns true. Returns false, and counts nothing, when the address
    /// has used all 30 in the last 10 minutes.
    /// </summary>
    public bool TryUse(string address)
    {
        ArgumentNullException.ThrowIfNull(address);

        lock (_lock)
        {
            ForgetOldUses();

            if (!_usesByAddress.TryGetValue(address, out var uses))
            {
                uses = new Queue<long>();
                _usesByAddress.Add(address, uses);
            }

            if (uses.Count < MaxUses)
            {
                uses.Enqueue(_timeProvider.GetTimestamp());

                return true;
            }
        }

        LogLimitReached(MaxUses);

        return false;
    }

    /// <summary>
    /// Goes through every address, so that no address stays in memory because its visitor did not come back.
    /// </summary>
    private void ForgetOldUses()
    {
        foreach (var (address, uses) in _usesByAddress)
        {
            while (uses.TryPeek(out var oldestUse) && _timeProvider.GetElapsedTime(oldestUse) >= Window)
            {
                uses.Dequeue();
            }

            if (uses.Count == 0)
            {
                _usesByAddress.Remove(address);
            }
        }
    }

    // Plan section 5: the count only. The address is never logged.
    [LoggerMessage(Level = LogLevel.Warning, Message = "Fair-use limit reached. Count={Count}")]
    private partial void LogLimitReached(int count);
}
