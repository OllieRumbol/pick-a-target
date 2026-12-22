using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;

namespace PickATarget.Functions;

/// <summary>
/// Temporary. <c>GET /api/headers</c> shows which header holds the visitor's address, for check B
/// (plan section 7.2, test 35). It is removed after check B.
/// </summary>
/// <remarks>
/// Azure adds its own access tokens to each request, in Authorization and X-MS-AUTH-TOKEN. So only the headers
/// that can hold the visitor's address are returned with a value. The others are returned by name only.
/// The answer is JSON, so a browser never runs what it echoes. The function has no logger, because a header
/// can hold the visitor's address, which plan section 5 does not allow in the log.
/// </remarks>
public static class HeadersFunction
{
    private static readonly string[] AddressHeaders = ["CLIENT-IP", "X-Original-For", "X-Forwarded-For"];

    [Function("Headers")]
    public static IResult Run([HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "headers")] HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var addressHeaders = AddressHeaders
            .Where(request.Headers.ContainsKey)
            .ToDictionary(name => name, name => request.Headers[name].ToString());

        var otherHeaderNames = request.Headers.Keys
            .Except(AddressHeaders, StringComparer.OrdinalIgnoreCase)
            .Order(StringComparer.OrdinalIgnoreCase);

        return Results.Json(new { addressHeaders, otherHeaderNames });
    }
}
