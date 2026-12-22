using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Testing;
using PickATarget.Functions.Middleware;

namespace PickATarget.Functions.Tests;

/// <summary>
/// Every API answer, an error included, asks search engines not to list it and is never cached (plan section 6).
/// </summary>
[TestClass]
public sealed class ResponseHeadersMiddlewareTests
{
    [TestMethod]
    public async Task Invoke_FunctionAnswers_TheAnswerHasTheHeadersOfPlan6()
    {
        var middleware = new ResponseHeadersMiddleware();
        var httpContext = TestHttp.CreateContext();
        var context = new FakeFunctionContext(httpContext);

        await middleware.Invoke(context, _ => Results.Ok(new { answer = 1 }).ExecuteAsync(httpContext));

        AssertHasTheHeadersOfPlan6(httpContext.Response);
    }

    // The order in Program.cs: the headers first, then the error handling, so that an error answer has them too.
    [TestMethod]
    public async Task Invoke_FunctionThrows_TheErrorAnswerHasTheHeadersOfPlan6()
    {
        var headersMiddleware = new ResponseHeadersMiddleware();
        var errorMiddleware = new ExceptionHandlingMiddleware(new FakeLogger<ExceptionHandlingMiddleware>());
        var httpContext = TestHttp.CreateContext();
        var context = new FakeFunctionContext(httpContext);

        await headersMiddleware.Invoke(
            context,
            functionContext => errorMiddleware.Invoke(functionContext, _ => throw new InvalidOperationException("Unexpected")));

        Assert.AreEqual(StatusCodes.Status500InternalServerError, httpContext.Response.StatusCode);
        AssertHasTheHeadersOfPlan6(httpContext.Response);
    }

    internal static void AssertHasTheHeadersOfPlan6(HttpResponse response)
    {
        Assert.AreEqual("noindex, nofollow", response.Headers["X-Robots-Tag"].ToString());
        Assert.AreEqual("no-store", response.Headers.CacheControl.ToString());
        Assert.AreEqual("nosniff", response.Headers.XContentTypeOptions.ToString());
    }
}
