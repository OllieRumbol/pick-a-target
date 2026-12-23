namespace PickATarget.Services;

/// <summary>
/// Keeps one read for each day, so that archers who open the page close together share it (spec section 6.7,
/// Load on Picktime). Plan section 3.5 holds the rules, and why this is a class of our own.
/// </summary>
public sealed class SharedDays
{
    /// <summary>
    /// Plan section 3.5: a read is shared for 45 seconds from its start.
    /// </summary>
    public static readonly TimeSpan SharedFor = TimeSpan.FromSeconds(45);

    private readonly DayReader _dayReader;
    private readonly TimeProvider _timeProvider;
    private readonly Lock _lock = new();

    // The newest read of each day. An older read is not in here, so it cannot replace a newer one when it ends.
    // A day that has passed stays until Azure stops the app. That is one small entry for each day.
    private readonly Dictionary<DateOnly, SharedDayRead> _newestReads = [];

    public SharedDays(DayReader dayReader, TimeProvider timeProvider)
    {
        ArgumentNullException.ThrowIfNull(dayReader);
        ArgumentNullException.ThrowIfNull(timeProvider);

        _dayReader = dayReader;
        _timeProvider = timeProvider;
    }

    /// <summary>
    /// Adds the caller to one read for each date. A date in <paramref name="freshDates"/> always gets a new read,
    /// which is the shared one from then on. The caller must call <see cref="Leave"/> with the result, once.
    /// </summary>
    public IReadOnlyList<JoinedDay> Join(IReadOnlyList<DateOnly> dates, IReadOnlySet<DateOnly> freshDates)
    {
        ArgumentNullException.ThrowIfNull(dates);
        ArgumentNullException.ThrowIfNull(freshDates);

        lock (_lock)
        {
            return [.. dates.Select(date => JoinDay(date, freshDates.Contains(date)))];
        }
    }

    /// <summary>
    /// Takes the caller off its reads. A read that nobody waits for any more is stopped, and is not shared.
    /// </summary>
    public void Leave(IReadOnlyList<JoinedDay> joinedDays)
    {
        ArgumentNullException.ThrowIfNull(joinedDays);

        var unwantedReads = new List<SharedDayRead>();

        lock (_lock)
        {
            foreach (var read in joinedDays.Select(day => day.Read))
            {
                read.CallersWaiting--;

                if (read.CallersWaiting == 0 && !read.HasEnded)
                {
                    StopSharing(read);
                    unwantedReads.Add(read);
                }
            }
        }

        // The last day first. Its reads are the ones that wait for one of the 16 places, so they are gone
        // before an earlier day gives its places back.
        foreach (var read in unwantedReads.AsEnumerable().Reverse())
        {
            read.Stop();
        }
    }

    private JoinedDay JoinDay(DateOnly date, bool isFresh)
    {
        var newestRead = _newestReads.GetValueOrDefault(date);
        var canShare = !isFresh
            && newestRead is not null
            && _timeProvider.GetElapsedTime(newestRead.StartedAt) < SharedFor;

        if (canShare)
        {
            newestRead!.CallersWaiting++;

            return new JoinedDay(newestRead, StartedHere: false);
        }

        var newRead = new SharedDayRead(date, _timeProvider.GetTimestamp(), ReadAsync) { CallersWaiting = 1 };
        _newestReads[date] = newRead;

        return new JoinedDay(newRead, StartedHere: true);
    }

    private async Task<DayRead> ReadAsync(SharedDayRead read)
    {
        var isLoaded = false;
        try
        {
            var day = await _dayReader.ReadDayAsync(read.Date, read.StopToken);
            isLoaded = day.Response.Loaded;

            return day;
        }
        finally
        {
            End(read, isLoaded);
        }
    }

    private void End(SharedDayRead read, bool isLoaded)
    {
        lock (_lock)
        {
            read.HasEnded = true;

            // Plan section 3.5: a failed day is never kept.
            if (!isLoaded)
            {
                StopSharing(read);
            }
        }
    }

    // A newer read of the same day stays.
    private void StopSharing(SharedDayRead read)
    {
        if (_newestReads.GetValueOrDefault(read.Date) == read)
        {
            _newestReads.Remove(read.Date);
        }
    }
}
