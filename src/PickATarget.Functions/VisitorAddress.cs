using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;

namespace PickATarget.Functions;

/// <summary>
/// The visitor's internet address, for the fair-use limits only. Plan section 6 (Visitor's address) holds the rule.
/// Never log it. The same data also holds Azure's access tokens, so nothing else is taken from it.
/// </summary>
public static class VisitorAddress
{
    /// <summary>
    /// Every request with no usable address counts as this one visitor.
    /// </summary>
    public const string NotKnown = "not known";

    private const string HeadersEntry = "Headers";
    private const string ForwardedForHeader = "X-Forwarded-For";

    /// <summary>
    /// True when the request could replace the real headers in the trigger's data. The host fills that data from
    /// the query string and a JSON body first, and adds the real headers only when no entry has the name "Headers".
    /// A request with a limit here never needs a body, so any body counts. A chunked body has no length, only the
    /// Transfer-Encoding header.
    /// </summary>
    public static bool CanBeForged(HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        // The query's names match in any letter case.
        return request.Query.ContainsKey(HeadersEntry)
            || request.ContentLength > 0
            || request.Headers.TransferEncoding.Count > 0;
    }

    /// <summary>
    /// Returns the visitor's address without its port, or <see cref="NotKnown"/>. Check <see cref="CanBeForged"/> first.
    /// </summary>
    public static string Read(FunctionContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        var forwardedFor = ReadForwardedFor(context) ?? string.Empty;
        var entries = forwardedFor.Split(',', StringSplitOptions.TrimEntries);

        // The last entry is Azure's own proxy, and the one before it is the visitor.
        // Anything before those two came from the visitor, and can be false.
        if (entries.Length < 2 || !IPEndPoint.TryParse(entries[^2], out var visitor))
        {
            return NotKnown;
        }

        return visitor.Address.ToString();
    }

    /// <summary>
    /// The request itself holds only the proxy's address, so the original header comes from the trigger's data.
    /// </summary>
    private static string? ReadForwardedFor(FunctionContext context)
    {
        if (!context.BindingContext.BindingData.TryGetValue(HeadersEntry, out var headers) || headers is not string headersJson)
        {
            return null;
        }

        using var json = JsonDocument.Parse(headersJson);

        return json.RootElement.EnumerateObject()
            .Where(header => header.Name.Equals(ForwardedForHeader, StringComparison.OrdinalIgnoreCase))
            .Select(header => header.Value.ToString())
            .FirstOrDefault();
    }
}
