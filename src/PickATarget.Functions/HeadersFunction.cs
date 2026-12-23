using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;

namespace PickATarget.Functions;

/// <summary>
/// Temporary. <c>GET /api/headers</c> shows where the visitor's address is, for check B
/// (plan section 7.2, test 35). It is removed after check B.
/// </summary>
/// <remarks>
/// Azure adds its own access tokens to each request, in Authorization and X-MS-AUTH-TOKEN. So only the three
/// address headers are returned with a value. The others are returned by name only.
/// The host replaces X-Forwarded-For with the address that connected to it. ASP.NET Core moves that address to the
/// connection, so it is returned too. The trigger still has the header as the host received it, but next to the
/// access tokens, so only X-Forwarded-For is taken from there.
/// The answer is JSON, so a browser never runs what it echoes. The function has no logger, because a header
/// can hold the visitor's address, which plan section 5 does not allow in the log.
/// </remarks>
public static class HeadersFunction
{
    private static readonly string[] AddressHeaders = ["CLIENT-IP", "X-Original-For", "X-Forwarded-For"];

    [Function("Headers")]
    public static IResult Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "headers")] HttpRequest request,
        FunctionContext context)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(context);

        var addressHeaders = AddressHeaders
            .Where(request.Headers.ContainsKey)
            .ToDictionary(name => name, name => request.Headers[name].ToString());

        var otherHeaderNames = request.Headers.Keys
            .Except(AddressHeaders, StringComparer.OrdinalIgnoreCase)
            .Order(StringComparer.OrdinalIgnoreCase);

        var connectionAddress = request.HttpContext.Connection.RemoteIpAddress?.ToString();

        var originalForwardedFor = ReadOriginalForwardedFor(request, context);

        return Results.Json(new { connectionAddress, originalForwardedFor, addressHeaders, otherHeaderNames });
    }

    private static string? ReadOriginalForwardedFor(HttpRequest request, FunctionContext context)
    {
        // The host also puts the query string and a JSON body in the trigger's data. There, a visitor's own
        // "Headers" takes the place of the real headers, so such a request gets no value.
        var visitorCanReplaceHeaders = request.Query.ContainsKey("Headers") || request.ContentLength > 0;
        if (visitorCanReplaceHeaders)
        {
            return null;
        }

        // The trigger gives the headers as one JSON object, in a string.
        if (!context.BindingContext.BindingData.TryGetValue("Headers", out var headers) || headers is not string headersJson)
        {
            return null;
        }

        using var json = JsonDocument.Parse(headersJson);

        return json.RootElement.EnumerateObject()
            .Where(header => header.Name.Equals("X-Forwarded-For", StringComparison.OrdinalIgnoreCase))
            .Select(header => header.Value.ToString())
            .FirstOrDefault();
    }
}
