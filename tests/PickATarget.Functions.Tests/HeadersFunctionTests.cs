using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Testing;
using PickATarget.Functions.Middleware;

namespace PickATarget.Functions.Tests;

/// <summary>
/// Test 35 in plan section 7.2: the temporary function for check B returns only the request's headers,
/// as JSON with nosniff and no-store, and logs nothing.
/// </summary>
[TestClass]
public sealed class HeadersFunctionTests
{
    // Invented, from the range kept for documentation (RFC 5737).
    private const string VisitorAddress = "203.0.113.7";

    [TestMethod]
    public async Task Run_ThroughTheMiddleware_ReturnsOnlyTheRequestHeadersAsJsonWithNosniffAndNoStore()
    {
        var httpContext = TestHttp.CreateContext();
        httpContext.Request.Headers["X-Forwarded-For"] = VisitorAddress;
        httpContext.Request.Headers["Referer"] = "<script>alert(1)</script>";
        httpContext.Request.QueryString = new QueryString("?echo=query-value");
        httpContext.Request.Headers.Cookie = "session=cookie-value";
        // HeadersFunction takes no logger, so the only logger in the pipeline is the error middleware's.
        var logger = new FakeLogger<ExceptionHandlingMiddleware>();

        await RunThroughTheMiddlewareAsync(httpContext, logger);

        Assert.AreEqual(StatusCodes.Status200OK, httpContext.Response.StatusCode);
        Assert.StartsWith("application/json", httpContext.Response.ContentType);
        ResponseHeadersMiddlewareTests.AssertHasTheHeadersOfPlan6(httpContext.Response);

        var body = TestHttp.ReadBody(httpContext);
        using var json = JsonDocument.Parse(body);
        var echoed = json.RootElement.EnumerateObject().ToDictionary(property => property.Name, property => property.Value.GetString());
        var expected = httpContext.Request.Headers.ToDictionary(header => header.Key, header => (string?)header.Value.ToString());
        CollectionAssert.AreEquivalent(expected.ToList(), echoed.ToList());
        Assert.DoesNotContain("query-value", body);

        Assert.AreEqual(0, logger.Collector.Count);
    }

    private static Task RunThroughTheMiddlewareAsync(HttpContext httpContext, FakeLogger<ExceptionHandlingMiddleware> logger)
    {
        var headersMiddleware = new ResponseHeadersMiddleware();
        var errorMiddleware = new ExceptionHandlingMiddleware(logger);
        var context = new FakeFunctionContext(httpContext);

        return headersMiddleware.Invoke(
            context,
            outer => errorMiddleware.Invoke(outer, _ => HeadersFunction.Run(httpContext.Request).ExecuteAsync(httpContext)));
    }
}
