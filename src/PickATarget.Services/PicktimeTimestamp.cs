using System.Globalization;

namespace PickATarget.Services;

/// <summary>
/// Picktime writes a date and time as a number in the form <c>yyyyMMddHHmm</c>, in London time (spec section 5).
/// </summary>
internal static class PicktimeTimestamp
{
    private const string Format = "yyyyMMddHHmm";

    /// <summary>
    /// The start of a day, such as <c>202612220000</c>. The invariant culture keeps the Gregorian calendar and
    /// ASCII digits, whatever the host's culture is.
    /// </summary>
    public static string StartOfDay(DateOnly date)
    {
        return date.ToDateTime(TimeOnly.MinValue).ToString(Format, CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// The start of an hour as a number, such as <c>202612221700</c>.
    /// </summary>
    public static long StartOfHour(DateOnly date, int hour)
    {
        var startTime = date.ToDateTime(new TimeOnly(hour, 0)).ToString(Format, CultureInfo.InvariantCulture);

        return long.Parse(startTime, CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// Reads a number such as <c>202612221700</c>. A number that is not a real date and time gives <c>false</c>.
    /// </summary>
    public static bool TryParse(long value, out DateTime dateAndTime)
    {
        return DateTime.TryParseExact(
            value.ToString(CultureInfo.InvariantCulture),
            Format,
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out dateAndTime);
    }
}
