using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;
using PickATarget.Functions.Middleware;

namespace PickATarget.Functions.Tests;

/// <summary>
/// An unexpected error returns Problem Details with a general message (plan section 4.1).
/// </summary>
[TestClass]
public sealed class ExceptionHandlingMiddlewareTests
{
    private const string InternalDetail = "Internal detail that must not reach the caller";

    [TestMethod]
    public async Task Invoke_FunctionThrows_LogsTheErrorAndReturns500WithTheGeneralMessageOnly()
    {
        var logger = new FakeLogger<ExceptionHandlingMiddleware>();
        var middleware = new ExceptionHandlingMiddleware(logger);
        var httpContext = TestHttp.CreateContext();
        var context = new FakeFunctionContext(httpContext);

        await middleware.Invoke(context, ThrowUnexpectedError);

        var error = logger.Collector.GetSnapshot().Single();
        Assert.AreEqual(LogLevel.Error, error.Level);
        Assert.IsInstanceOfType<InvalidOperationException>(error.Exception);

        var body = TestHttp.ReadBody(httpContext);
        Assert.AreEqual(StatusCodes.Status500InternalServerError, httpContext.Response.StatusCode);
        Assert.StartsWith("application/problem+json", httpContext.Response.ContentType);
        Assert.DoesNotContain(InternalDetail, body);
        Assert.DoesNotContain(nameof(InvalidOperationException), body);

        using var problem = JsonDocument.Parse(body);
        Assert.AreEqual(ExceptionHandlingMiddleware.GeneralMessage, problem.RootElement.GetProperty("title").GetString());
        Assert.AreEqual(500, problem.RootElement.GetProperty("status").GetInt32());
    }

    // A timeout also throws OperationCanceledException, but the caller did not stop, so it is an error.
    [TestMethod]
    public async Task Invoke_TimeoutWhileCallerHasNotStopped_Returns500()
    {
        var logger = new FakeLogger<ExceptionHandlingMiddleware>();
        var middleware = new ExceptionHandlingMiddleware(logger);
        var httpContext = TestHttp.CreateContext();
        var context = new FakeFunctionContext(httpContext);

        await middleware.Invoke(context, _ => throw new TaskCanceledException("The request timed out."));

        Assert.AreEqual(StatusCodes.Status500InternalServerError, httpContext.Response.StatusCode);
        Assert.AreEqual(1, logger.Collector.Count);
    }

    // The caller's own stop, such as a closed page, is not an error, so nothing is logged.
    [TestMethod]
    public async Task Invoke_CallerStops_RethrowsAndLogsNothing()
    {
        var logger = new FakeLogger<ExceptionHandlingMiddleware>();
        var middleware = new ExceptionHandlingMiddleware(logger);
        using var caller = new CancellationTokenSource();
        await caller.CancelAsync();
        var context = new FakeFunctionContext(TestHttp.CreateContext(), caller.Token);

        await Assert.ThrowsAsync<OperationCanceledException>(
            () => middleware.Invoke(context, functionContext => throw new OperationCanceledException(functionContext.CancellationToken)));

        Assert.AreEqual(0, logger.Collector.Count);
    }

    // Every function here is triggered by HTTP. If one is not, the host records the failure.
    [TestMethod]
    public async Task Invoke_NoHttpContext_LogsTheErrorAndRethrows()
    {
        var logger = new FakeLogger<ExceptionHandlingMiddleware>();
        var middleware = new ExceptionHandlingMiddleware(logger);
        var context = new FakeFunctionContext();

        await Assert.ThrowsExactlyAsync<InvalidOperationException>(() => middleware.Invoke(context, ThrowUnexpectedError));

        Assert.AreEqual(1, logger.Collector.Count);
    }

    private static Task ThrowUnexpectedError(FunctionContext context)
    {
        throw new InvalidOperationException(InternalDetail);
    }
}
