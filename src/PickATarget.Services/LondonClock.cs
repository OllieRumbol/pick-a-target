namespace PickATarget.Services;

/// <summary>
/// The date and time in London. Azure's clock is UTC, and in British Summer Time London midnight is 23:00 UTC
/// the day before, so the date must come from London time (spec section 6.1 rule 2).
/// </summary>
public sealed class LondonClock
{
    // The club is in London, so the time zone is a constant, not a setting.
    private const string LondonTimeZoneId = "Europe/London";

    private readonly TimeProvider _timeProvider;
    private readonly TimeZoneInfo _londonTimeZone;

    public LondonClock(TimeProvider timeProvider)
    {
        ArgumentNullException.ThrowIfNull(timeProvider);

        _timeProvider = timeProvider;

        // Looked up here, not in a static field, so that a host without the zone fails with a clear
        // TimeZoneNotFoundException, and not with a TypeInitializationException.
        _londonTimeZone = TimeZoneInfo.FindSystemTimeZoneById(LondonTimeZoneId);
    }

    public DateTime Now()
    {
        return TimeZoneInfo.ConvertTime(_timeProvider.GetUtcNow(), _londonTimeZone).DateTime;
    }

    public DateOnly Today()
    {
        return DateOnly.FromDateTime(Now());
    }
}
