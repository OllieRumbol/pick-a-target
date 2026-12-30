using System.Collections.Frozen;
using System.Globalization;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.DependencyInjection;
using PickATarget.Services;

namespace PickATarget.Functions;

/// <summary>
/// <c>GET /api/week</c>: the free hours of today and the next 7 days (plan section 3.3).
/// Unexpected errors are handled by <see cref="Middleware.ExceptionHandlingMiddleware"/>.
/// </summary>
public sealed class WeekFunction
{
    public const string FreshParameter = "fresh";

    private const string DateFormat = "yyyy-MM-dd";

    private readonly WeekReader _weekReader;
    private readonly FairUseLimit _freshReadLimit;

    public WeekFunction(WeekReader weekReader, [FromKeyedServices(FairUseLimit.FreshReads)] FairUseLimit freshReadLimit)
    {
        ArgumentNullException.ThrowIfNull(weekReader);
        ArgumentNullException.ThrowIfNull(freshReadLimit);

        _weekReader = weekReader;
        _freshReadLimit = freshReadLimit;
    }

    // Anonymous, because anyone with the link can use the app (spec section 6.7, Access).
    // The status is 200 even when no day loaded. The page then says that Picktime is not answering.
    [Function("Week")]
    public async Task<IResult> Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "week")] HttpRequest request,
        FunctionContext context,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(context);

        IReadOnlySet<DateOnly> freshDays = FrozenSet<DateOnly>.Empty;

        // A call without `fresh` has no limit, so its address is not needed.
        if (request.Query.TryGetValue(FreshParameter, out var fresh))
        {
            if (VisitorAddress.HasHeadersEntry(request.Query) || VisitorAddress.HasBody(request))
            {
                return Results.Problem(
                    title: "A call with fresh cannot have a body, or an entry with the name Headers.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            // Over the limit, the caller gets the shared copy (plan section 3.5).
            if (_freshReadLimit.TryUse(VisitorAddress.Read(context)))
            {
                freshDays = ParseDays(fresh.ToString());
            }
        }

        var week = await _weekReader.ReadWeekAsync(freshDays, ct);

        return Results.Ok(week);
    }

    /// <summary>
    /// Text that is not a date is ignored, as a day outside the week is (plan section 3.3).
    /// </summary>
    private static HashSet<DateOnly> ParseDays(string days)
    {
        var parsedDays = new HashSet<DateOnly>();

        foreach (var day in days.Split(','))
        {
            if (DateOnly.TryParseExact(day, DateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            {
                parsedDays.Add(date);
            }
        }

        return parsedDays;
    }
}
