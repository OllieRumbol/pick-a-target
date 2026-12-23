using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Web;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using PickATarget.Services;
using PickATarget.Services.Extensions;

namespace PickATarget.Functions.Tests;

/// <summary>
/// <c>GET /api/week</c> answers in the form in plan section 3.3. The week is read through the real registration,
/// with Picktime's answers from a stub.
/// </summary>
[TestClass]
public sealed class WeekFunctionTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);
    private static readonly TimeSpan WaitLimit = TimeSpan.FromSeconds(10);

    [TestMethod]
    public async Task Run_PicktimeAnswers_Returns200WithThe8DaysInTheFormOfPlan33()
    {
        // The second day has one half-target that cannot be read, so that both forms of a day are in the answer.
        using var services = BuildServices(request =>
        {
            var query = HttpUtility.ParseQueryString(request.RequestUri!.Query);
            var dateAndTime = query["dateAndTime"]!;
            var isFailingRead = dateAndTime == "202612230000" && query["schedulerId"] == Club.HalfTargets[0].SchedulerId;

            return isFailingRead
                ? new HttpResponseMessage(HttpStatusCode.InternalServerError)
                : Json($$"""{ "status": true, "message": "Success", "data": [{{dateAndTime[..8]}}0700, {{dateAndTime[..8]}}1700] }""");
        });
        var function = CreateFunction(services);
        var httpContext = TestHttp.CreateContext();

        var result = await function.Run(httpContext.Request, new FakeFunctionContext(httpContext), CancellationToken.None);
        var body = await TestHttp.ExecuteAsync(result, httpContext);

        Assert.AreEqual(StatusCodes.Status200OK, httpContext.Response.StatusCode);
        Assert.StartsWith("application/json", httpContext.Response.ContentType);

        using var json = JsonDocument.Parse(body);
        var days = json.RootElement.GetProperty("days");
        Assert.AreEqual(8, days.GetArrayLength());

        var today = days[0];
        Assert.AreEqual("2026-12-22", today.GetProperty("date").GetString());
        Assert.IsTrue(today.GetProperty("loaded").GetBoolean());
        var free = today.GetProperty("free");
        CollectionAssert.AreEqual(
            new[] { "1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b" },
            free.EnumerateObject().Select(property => property.Name).ToArray());
        CollectionAssert.AreEqual(new[] { 7, 17 }, free.GetProperty("1a").EnumerateArray().Select(hour => hour.GetInt32()).ToArray());

        var notLoaded = days[1];
        Assert.AreEqual("2026-12-23", notLoaded.GetProperty("date").GetString());
        Assert.IsFalse(notLoaded.GetProperty("loaded").GetBoolean());
        Assert.AreEqual(JsonValueKind.Null, notLoaded.GetProperty("free").ValueKind);
    }

    // The page says that Picktime is not answering. The API itself has not failed, so the status stays 200.
    [TestMethod]
    public async Task Run_PicktimeDoesNotAnswer_Returns200WithEveryDayNotLoaded()
    {
        using var services = BuildServices(_ => throw new HttpRequestException("No route to host"));
        var function = CreateFunction(services);
        var httpContext = TestHttp.CreateContext();

        var result = await function.Run(httpContext.Request, new FakeFunctionContext(httpContext), CancellationToken.None);
        var body = await TestHttp.ExecuteAsync(result, httpContext);

        Assert.AreEqual(StatusCodes.Status200OK, httpContext.Response.StatusCode);
        using var json = JsonDocument.Parse(body);
        var days = json.RootElement.GetProperty("days").EnumerateArray().ToArray();
        Assert.HasCount(8, days);
        Assert.IsTrue(days.All(day => !day.GetProperty("loaded").GetBoolean()));
    }

    // Test 8a. The 31st fresh read gets the shared copy: 200, with no new read from Picktime.
    [TestMethod]
    public async Task Run_31stFreshReadIn10Minutes_GetsTheSharedCopy()
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));
        var function = CreateFunction(services);
        await RunAsync(function, "?fresh=2026-12-22", ForwardedFor("203.0.113.7"));
        Assert.AreEqual(64, reads, "The first call reads the whole week.");

        for (var call = 2; call <= 30; call++)
        {
            await RunAsync(function, "?fresh=2026-12-22", ForwardedFor("203.0.113.7"));
        }

        Assert.AreEqual(64 + (29 * 8), reads, "Each of the first 30 calls reads its day.");

        var status = await RunAsync(function, "?fresh=2026-12-22", ForwardedFor("203.0.113.7"));
        Assert.AreEqual(StatusCodes.Status200OK, status);
        Assert.AreEqual(64 + (29 * 8), reads, "Call 31 reads nothing.");

        await RunAsync(function, "?fresh=2026-12-22", ForwardedFor("198.51.100.4"));
        Assert.AreEqual(64 + (30 * 8), reads, "Another address still gets a fresh read.");
    }

    // A normal visit has no limit, and does not use up the fresh reads.
    [TestMethod]
    public async Task Run_CallsWithoutFresh_DoNotCount()
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));
        var function = CreateFunction(services);

        for (var call = 1; call <= 31; call++)
        {
            await RunAsync(function, string.Empty, ForwardedFor("203.0.113.7"));
        }

        await RunAsync(function, "?fresh=2026-12-22", ForwardedFor("203.0.113.7"));

        Assert.AreEqual(64 + 8, reads);
    }

    // Plan section 3.3: `fresh` names several days, and what is not one of the 8 days is ignored.
    [TestMethod]
    [DataRow("?fresh=2026-12-22,2026-12-24", 2)]
    [DataRow("?fresh=2026-12-22&fresh=2026-12-24", 2)]
    [DataRow("?fresh=2026-12-22,2026-12-22", 1)]
    [DataRow("?fresh=2026-12-21,2026-12-30,2026-12-29", 1)]
    [DataRow("?fresh=tomorrow,,24/12/2026", 0)]
    [DataRow("?fresh=", 0)]
    public async Task Run_FreshDays_ReadsOnlyTheDaysOfTheWeekThatItNames(string query, int daysReadAgain)
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));
        var function = CreateFunction(services);
        await RunAsync(function, string.Empty, ForwardedFor("203.0.113.7"));

        var status = await RunAsync(function, query, ForwardedFor("203.0.113.7"));

        Assert.AreEqual(StatusCodes.Status200OK, status);
        Assert.AreEqual(64 + (daysReadAgain * 8), reads);
    }

    // Test 36: false entries before Azure's two do not give a visitor a new count.
    [TestMethod]
    public async Task Run_VisitorSendsFalseAddresses_StaysInOneCount()
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));
        var function = CreateFunction(services);

        for (var call = 1; call <= 31; call++)
        {
            await RunAsync(function, "?fresh=2026-12-22", ForwardedFor($"192.0.2.{call}, 203.0.113.7:{50000 + call}"));
        }

        Assert.AreEqual(64 + (29 * 8), reads, "Call 31 reads nothing.");
    }

    // Test 36: requests with no usable address share one count.
    [TestMethod]
    public async Task Run_RequestsWithNoUsableAddress_ShareOneCount()
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));
        var function = CreateFunction(services);

        for (var call = 1; call <= 31; call++)
        {
            var bindingData = call % 2 == 0 ? new Dictionary<string, object?>() : ForwardedFor($"not-an-address-{call}");
            await RunAsync(function, "?fresh=2026-12-22", bindingData);
        }

        Assert.AreEqual(64 + (29 * 8), reads, "Call 31 reads nothing.");
    }

    // Test 36: a request that could replace the real headers is refused, and reads nothing.
    [TestMethod]
    [DataRow("?fresh=2026-12-22&Headers={}", null)]
    [DataRow("?headers=x&fresh=2026-12-22", null)]
    [DataRow("?fresh=2026-12-22&HEADERS", null)]
    [DataRow("?fresh=2026-12-22", """{ "Headers": "{}" }""")]
    [DataRow("?fresh=2026-12-22", """{ "headers": "{}" }""")]
    public async Task Run_FreshWithItsOwnHeadersEntry_Returns400WithProblemDetailsAndReadsNothing(string query, string? body)
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));
        var function = CreateFunction(services);
        var httpContext = CreateContext(query, body);

        var result = await function.Run(httpContext.Request, new FakeFunctionContext(httpContext), CancellationToken.None);
        await TestHttp.ExecuteAsync(result, httpContext);

        Assert.AreEqual(StatusCodes.Status400BadRequest, httpContext.Response.StatusCode);
        Assert.StartsWith("application/problem+json", httpContext.Response.ContentType);
        Assert.AreEqual(0, reads);
    }

    // Plan section 3.3: any body is refused, also one that has no `Headers` entry, or no length.
    [TestMethod]
    [DataRow(false)]
    [DataRow(true)]
    public async Task Run_FreshWithAnyBody_Returns400(bool isChunked)
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));
        var httpContext = CreateContext("?fresh=2026-12-22", body: "text");
        if (isChunked)
        {
            httpContext.Request.ContentLength = null;
            httpContext.Request.Headers.TransferEncoding = "chunked";
        }

        var result = await CreateFunction(services).Run(httpContext.Request, new FakeFunctionContext(httpContext), CancellationToken.None);
        await TestHttp.ExecuteAsync(result, httpContext);

        Assert.AreEqual(StatusCodes.Status400BadRequest, httpContext.Response.StatusCode);
        Assert.AreEqual(0, reads);
    }

    // Test 33: the function passes on the stop when the archer closes the page.
    [TestMethod]
    public async Task Run_ArcherClosesThePage_StopsTheReads()
    {
        using var readStarted = new SemaphoreSlim(0);
        using var readStopped = new SemaphoreSlim(0);
        using var services = BuildServices(async (_, ct) =>
        {
            readStarted.Release();
            using var onStop = ct.Register(() => readStopped.Release());
            await Task.Delay(Timeout.Infinite, ct);

            return Json("{}");
        });
        var httpContext = CreateContext(string.Empty, body: null);
        using var page = new CancellationTokenSource();

        var running = CreateFunction(services).Run(httpContext.Request, new FakeFunctionContext(httpContext), page.Token);
        Assert.IsTrue(await readStarted.WaitAsync(WaitLimit), "A read started.");
        await page.CancelAsync();

        Assert.IsTrue(await readStopped.WaitAsync(WaitLimit), "The read stopped.");
        await Assert.ThrowsAsync<OperationCanceledException>(() => running);
    }

    // Plan section 3.3: a call without `fresh` has no limit, so it is not checked.
    [TestMethod]
    public async Task Run_HeadersEntryWithoutFresh_Returns200()
    {
        var reads = 0;
        using var services = BuildServices(request => FreeAt17(request, ref reads));

        var status = await RunAsync(CreateFunction(services), "?Headers=x", []);

        Assert.AreEqual(StatusCodes.Status200OK, status);
    }

    private static WeekFunction CreateFunction(ServiceProvider services)
    {
        return new WeekFunction(services.GetRequiredService<WeekReader>(), services.GetRequiredService<FairUseLimit>());
    }

    private static async Task<int> RunAsync(WeekFunction function, string query, Dictionary<string, object?> bindingData)
    {
        var httpContext = CreateContext(query, body: null);
        var context = new FakeFunctionContext(httpContext) { BindingData = bindingData };

        var result = await function.Run(httpContext.Request, context, CancellationToken.None);
        await TestHttp.ExecuteAsync(result, httpContext);

        return httpContext.Response.StatusCode;
    }

    private static DefaultHttpContext CreateContext(string query, string? body)
    {
        var httpContext = TestHttp.CreateContext();
        httpContext.Request.QueryString = new QueryString(query);

        if (body is not null)
        {
            var bytes = Encoding.UTF8.GetBytes(body);
            httpContext.Request.ContentLength = bytes.Length;
            httpContext.Request.Body = new MemoryStream(bytes);
        }

        return httpContext;
    }

    /// <summary>
    /// The trigger's data for a visitor, with Azure's own proxy as the last entry.
    /// </summary>
    private static Dictionary<string, object?> ForwardedFor(string visitor)
    {
        var headers = new Dictionary<string, string> { ["X-Forwarded-For"] = $"{visitor}, 192.0.2.9:443" };

        return new Dictionary<string, object?> { ["Headers"] = JsonSerializer.Serialize(headers) };
    }

    private static HttpResponseMessage FreeAt17(HttpRequestMessage request, ref int reads)
    {
        Interlocked.Increment(ref reads);
        var date = HttpUtility.ParseQueryString(request.RequestUri!.Query)["dateAndTime"]![..8];

        return Json($$"""{ "status": true, "message": "Success", "data": [{{date}}1700] }""");
    }

    private static ServiceProvider BuildServices(Func<HttpRequestMessage, HttpResponseMessage> respond)
    {
        return BuildServices((request, _) => Task.FromResult(respond(request)));
    }

    private static ServiceProvider BuildServices(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Picktime:BaseUrl"] = "https://picktime.test/" })
            .Build();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddPicktimeServices(configuration);
        services.AddSingleton<TimeProvider>(new FakeTimeProvider(Now));
        services.ConfigureHttpClientDefaults(builder => builder.ConfigurePrimaryHttpMessageHandler(() => new StubHandler(respond)));

        return services.BuildServiceProvider();
    }

    private static HttpResponseMessage Json(string body)
    {
        return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
    }

    private sealed class StubHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            return respond(request, cancellationToken);
        }
    }
}
