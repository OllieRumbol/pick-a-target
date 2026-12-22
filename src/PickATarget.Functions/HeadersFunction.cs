using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;

namespace PickATarget.Functions;

/// <summary>
/// Temporary. <c>GET /api/headers</c> returns the headers of the caller's own request, so that check B can find
/// which one holds the visitor's address (plan section 7.2, test 35). It is removed after check B.
/// </summary>
/// <remarks>
/// The answer is JSON, so a browser never runs what it echoes. The function has no logger, because a header
/// can hold the visitor's address, which plan section 5 does not allow in the log.
/// </remarks>
public static class HeadersFunction
{
    [Function("Headers")]
    public static IResult Run([HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "headers")] HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var headers = request.Headers.ToDictionary(
            header => header.Key,
            header => header.Value.ToString(),
            StringComparer.OrdinalIgnoreCase);

        return Results.Json(headers);
    }
}
