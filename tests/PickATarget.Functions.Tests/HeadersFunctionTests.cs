using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging.Testing;
using PickATarget.Functions.Middleware;

namespace PickATarget.Functions.Tests;

/// <summary>
/// Test 35 in plan section 7.2: the temporary function for check B returns the connection's address, the values
/// of only the three address headers, the original X-Forwarded-For value, and only the names of the others,
/// as JSON with nosniff and no-store, and logs nothing.
/// </summary>
[TestClass]
public sealed class HeadersFunctionTests
{
    // Invented, from the range kept for documentation (RFC 5737).
    private const string VisitorAddress = "203.0.113.7";
    private const string ConnectionAddress = "198.51.100.4";
    private const string OriginalForwardedFor = "192.0.2.9:51234, 198.51.100.4:443";

    [TestMethod]
    public async Task Run_ThroughTheMiddleware_ReturnsOnlyTheAddressValuesAndTheOtherNames()
    {
        var httpContext = TestHttp.CreateContext();
        httpContext.Connection.RemoteIpAddress = IPAddress.Parse(ConnectionAddress);
        // Lower case, because header names match in any case.
        httpContext.Request.Headers["client-ip"] = VisitorAddress;
        httpContext.Request.Headers["X-Original-For"] = VisitorAddress;
        httpContext.Request.Headers["X-Forwarded-For"] = VisitorAddress;
        httpContext.Request.Headers.Authorization = "Bearer secret-value";
        httpContext.Request.Headers["X-MS-AUTH-TOKEN"] = "Bearer secret-value";
        httpContext.Request.Headers.Cookie = "session=secret-value";
        httpContext.Request.QueryString = new QueryString("?echo=secret-value");
        // HeadersFunction takes no logger, so the only logger in the pipeline is the error middleware's.
        var logger = new FakeLogger<ExceptionHandlingMiddleware>();

        // The host puts every header in the trigger's data, with the access tokens.
        var triggerHeaders = JsonSerializer.Serialize(new Dictionary<string, string>
        {
            ["Authorization"] = "Bearer secret-value",
            ["X-MS-AUTH-TOKEN"] = "Bearer secret-value",
            ["x-forwarded-for"] = OriginalForwardedFor,
        });
        var context = new FakeFunctionContext(httpContext)
        {
            BindingData = new Dictionary<string, object?> { ["Headers"] = triggerHeaders },
        };

        await RunThroughTheMiddlewareAsync(httpContext, context, logger);

        Assert.AreEqual(StatusCodes.Status200OK, httpContext.Response.StatusCode);
        Assert.StartsWith("application/json", httpContext.Response.ContentType);
        ResponseHeadersMiddlewareTests.AssertHasTheHeadersOfPlan6(httpContext.Response);

        var body = TestHttp.ReadBody(httpContext);
        using var json = JsonDocument.Parse(body);
        Assert.AreEqual(ConnectionAddress, json.RootElement.GetProperty("connectionAddress").GetString());
        Assert.AreEqual(OriginalForwardedFor, json.RootElement.GetProperty("originalForwardedFor").GetString());

        var addressHeaders = json.RootElement.GetProperty("addressHeaders").EnumerateObject().ToList();
        CollectionAssert.AreEquivalent(
            new[] { "CLIENT-IP", "X-Original-For", "X-Forwarded-For" },
            addressHeaders.Select(header => header.Name).ToList());
        Assert.IsTrue(addressHeaders.All(header => header.Value.GetString() == VisitorAddress));

        var otherHeaderNames = json.RootElement.GetProperty("otherHeaderNames").EnumerateArray().Select(name => name.GetString()).ToList();
        CollectionAssert.AreEquivalent(new[] { "Authorization", "Cookie", "X-MS-AUTH-TOKEN" }, otherHeaderNames);
        Assert.DoesNotContain("secret-value", body);

        Assert.AreEqual(0, logger.Collector.Count);
    }

    [TestMethod]
    [DataRow("?headers=x", null, DisplayName = "In the query string")]
    [DataRow("", 40L, DisplayName = "In a body")]
    public async Task Run_WhenTheVisitorSendsTheirOwnHeadersEntry_ReturnsNoOriginalValue(string query, long? contentLength)
    {
        var httpContext = TestHttp.CreateContext();
        httpContext.Request.QueryString = new QueryString(query);
        httpContext.Request.ContentLength = contentLength;
        // What the host then has in the trigger's data: the visitor's own text.
        var context = new FakeFunctionContext(httpContext)
        {
            BindingData = new Dictionary<string, object?> { ["Headers"] = $$"""{"X-Forwarded-For":"{{VisitorAddress}}"}""" },
        };

        await RunThroughTheMiddlewareAsync(httpContext, context, new FakeLogger<ExceptionHandlingMiddleware>());

        Assert.AreEqual(StatusCodes.Status200OK, httpContext.Response.StatusCode);
        using var json = JsonDocument.Parse(TestHttp.ReadBody(httpContext));
        Assert.AreEqual(JsonValueKind.Null, json.RootElement.GetProperty("originalForwardedFor").ValueKind);
    }

    private static Task RunThroughTheMiddlewareAsync(
        HttpContext httpContext,
        FunctionContext context,
        FakeLogger<ExceptionHandlingMiddleware> logger)
    {
        var headersMiddleware = new ResponseHeadersMiddleware();
        var errorMiddleware = new ExceptionHandlingMiddleware(logger);

        return headersMiddleware.Invoke(
            context,
            outer => errorMiddleware.Invoke(outer, _ => HeadersFunction.Run(httpContext.Request, context).ExecuteAsync(httpContext)));
    }
}
