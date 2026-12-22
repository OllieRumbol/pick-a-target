using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Middleware;

namespace PickATarget.Functions.Middleware;

/// <summary>
/// Sets the headers that every API answer needs, errors included. Azure's global headers in
/// <c>staticwebapp.config.json</c> do not reach API answers, so the API sends these itself (plan section 6).
/// </summary>
public sealed class ResponseHeadersMiddleware : IFunctionsWorkerMiddleware
{
    public const string RobotsTagHeader = "X-Robots-Tag";
    public const string RobotsTagValue = "noindex, nofollow";
    public const string CacheControlValue = "no-store";
    public const string ContentTypeOptionsValue = "nosniff";

    public Task Invoke(FunctionContext context, FunctionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        // Set before the function runs, so that an answer from any later step carries them.
        var httpContext = context.GetHttpContext();
        if (httpContext is not null)
        {
            var headers = httpContext.Response.Headers;
            headers[RobotsTagHeader] = RobotsTagValue;
            headers.CacheControl = CacheControlValue;
            headers.XContentTypeOptions = ContentTypeOptionsValue;
        }

        return next(context);
    }
}
