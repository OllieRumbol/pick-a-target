using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using PickATarget.Services;

namespace PickATarget.Functions;

/// <summary>
/// <c>GET /api/week</c>: the free hours of today and the next 7 days (plan section 3.3).
/// Unexpected errors are handled by <see cref="Middleware.ExceptionHandlingMiddleware"/>.
/// </summary>
public sealed class WeekFunction
{
    private readonly WeekReader _weekReader;

    public WeekFunction(WeekReader weekReader)
    {
        ArgumentNullException.ThrowIfNull(weekReader);

        _weekReader = weekReader;
    }

    // Anonymous, because anyone with the link can use the app (spec section 6.7, Access).
    // The status is 200 even when no day loaded. The page then says that Picktime is not answering.
    [Function("Week")]
    public async Task<IResult> Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "week")] HttpRequest request,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);

        var week = await _weekReader.ReadWeekAsync(ct);

        return Results.Ok(week);
    }
}
