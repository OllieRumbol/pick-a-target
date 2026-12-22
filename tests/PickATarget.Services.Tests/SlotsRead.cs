using System.Globalization;
using System.Web;

namespace PickATarget.Services.Tests;

/// <summary>
/// What one read asked for, taken from its address, and answers in Picktime's form (spec section 5.1).
/// </summary>
internal sealed record SlotsRead(string HalfTargetName, DateOnly Date)
{
    public static SlotsRead From(HttpRequestMessage request)
    {
        var query = HttpUtility.ParseQueryString(request.RequestUri!.Query);
        var schedulerId = query["schedulerId"];
        var halfTarget = Club.HalfTargets.Single(target => target.SchedulerId == schedulerId);
        var date = DateOnly.ParseExact(query["dateAndTime"]![..8], "yyyyMMdd", CultureInfo.InvariantCulture);

        return new SlotsRead(halfTarget.Name, date);
    }

    /// <summary>
    /// A successful answer that lists the given start hours of this read's day.
    /// </summary>
    public string FreeAnswer(params int[] hours)
    {
        var startTimes = hours.Select(hour => Date.ToString("yyyyMMdd", CultureInfo.InvariantCulture) + hour.ToString("00", CultureInfo.InvariantCulture) + "00");

        return $$"""{ "status": true, "message": "Success", "data": [{{string.Join(", ", startTimes)}}], "version": "1.0.0" }""";
    }
}
