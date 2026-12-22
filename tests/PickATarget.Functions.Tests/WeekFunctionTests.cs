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
        var function = new WeekFunction(services.GetRequiredService<WeekReader>());
        var httpContext = TestHttp.CreateContext();

        var result = await function.Run(httpContext.Request, CancellationToken.None);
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
        var function = new WeekFunction(services.GetRequiredService<WeekReader>());
        var httpContext = TestHttp.CreateContext();

        var result = await function.Run(httpContext.Request, CancellationToken.None);
        var body = await TestHttp.ExecuteAsync(result, httpContext);

        Assert.AreEqual(StatusCodes.Status200OK, httpContext.Response.StatusCode);
        using var json = JsonDocument.Parse(body);
        var days = json.RootElement.GetProperty("days").EnumerateArray().ToArray();
        Assert.HasCount(8, days);
        Assert.IsTrue(days.All(day => !day.GetProperty("loaded").GetBoolean()));
    }

    private static ServiceProvider BuildServices(Func<HttpRequestMessage, HttpResponseMessage> respond)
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

    private sealed class StubHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            return Task.FromResult(respond(request));
        }
    }
}
