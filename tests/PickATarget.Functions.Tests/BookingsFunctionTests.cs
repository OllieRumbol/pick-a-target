using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.Extensions.Time.Testing;
using PickATarget.Services;

namespace PickATarget.Functions.Tests;

/// <summary>
/// <c>POST /api/bookings</c> answers in the form in plan section 3.3, and only an allowed hour reaches Picktime.
/// </summary>
[TestClass]
public sealed class BookingsFunctionTests
{
    private const string Booked = """{ "status": true, "message": "Appointment fixed", "data": { "id": "1" } }""";
    private const string Taken = """{ "status": false, "message": "Another event or booking is overlapping with this time." }""";
    private const string Refused = """{ "status": false, "message": "Auth token validation error" }""";

    private static readonly TimeSpan WaitLimit = TimeSpan.FromSeconds(10);

    // Plan section 3.3: the four outcomes, with the words that the page reads.
    [TestMethod]
    [DataRow(HttpStatusCode.OK, Booked, "booked")]
    [DataRow(HttpStatusCode.OK, Taken, "taken")]
    [DataRow(HttpStatusCode.Unauthorized, Refused, "notBooked")]
    [DataRow(HttpStatusCode.BadGateway, "", "notKnown")]
    public async Task Run_PicktimeAnswers_Returns200WithTheOutcome(HttpStatusCode picktimeStatus, string picktimeBody, string outcome)
    {
        var picktime = new Picktime(picktimeBody, picktimeStatus);
        using var services = picktime.BuildServices();

        var answer = await RunAsync(services, Body());

        Assert.AreEqual(StatusCodes.Status200OK, answer.Status);
        Assert.StartsWith("application/json", answer.ContentType);
        Assert.AreEqual($$"""{"outcome":"{{outcome}}"}""", answer.Body);
        Assert.AreEqual(1, picktime.Bookings);
    }

    // Test 10: what the validator refuses gets 400, and nothing reaches Picktime. BookingRequestValidatorTests has every rule.
    [TestMethod]
    [DataRow("target", "5a")]
    [DataRow("date", "2026-12-30")]
    [DataRow("email", "robin")]
    public async Task Run_RefusedBooking_Returns400WithProblemDetailsAndSendsNothing(string field, string value)
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        var answer = await RunAsync(services, Body(body => body[field] = value));

        AssertRefused(answer, picktime);
        using var problem = JsonDocument.Parse(answer.Body);
        Assert.IsFalse(problem.RootElement.TryGetProperty("reason", out _), "Only a started hour has a reason.");
    }

    // Plan section 3.3: the page has its own words for a started hour.
    [TestMethod]
    public async Task Run_HourHasStarted_Returns400WithTheReasonStarted()
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        var answer = await RunAsync(services, Body(body => body["hour"] = 12));

        AssertRefused(answer, picktime);
        using var problem = JsonDocument.Parse(answer.Body);
        Assert.AreEqual("started", problem.RootElement.GetProperty("reason").GetString());
    }

    // Test 10: a body that is not a complete booking.
    [TestMethod]
    [DataRow("", DisplayName = "Empty")]
    [DataRow("Robin", DisplayName = "Not JSON")]
    [DataRow("[]", DisplayName = "A list")]
    [DataRow("null", DisplayName = "Null")]
    [DataRow("""{ "date": "2026-12-22", "hour": 17, "target": "2a", "firstName": "Robin", "lastName": "Sample" }""", DisplayName = "No email")]
    [DataRow("""{ "hour": 17, "target": "2a", "firstName": "Robin", "lastName": "Sample", "email": "robin@example.com" }""", DisplayName = "No date")]
    [DataRow("""{ "date": "2026-12-22", "hour": 17, "target": "2a", "firstName": null, "lastName": "Sample", "email": "robin@example.com" }""", DisplayName = "Null name")]
    [DataRow("""{ "date": "2026-12-22", "hour": 17, "target": "2a", "firstName": "Robin", "lastName": "Sample", "email": null }""", DisplayName = "Null email")]
    [DataRow("""{ "date": "22/12/2026", "hour": 17, "target": "2a", "firstName": "Robin", "lastName": "Sample", "email": "robin@example.com" }""", DisplayName = "Another form of date")]
    [DataRow("""{ "date": "2026-12-22", "hour": 17.5, "target": "2a", "firstName": "Robin", "lastName": "Sample", "email": "robin@example.com" }""", DisplayName = "Half an hour")]
    [DataRow("""{ "date": "2026-12-22", "hour": 17, "target": "2a", "firstName": "Robin", "lastName": "Sample", "email": "robin@example.com", "\ud800": 1 }""", DisplayName = "A field name that is not text")]
    public async Task Run_BodyIsNotABooking_Returns400AndSendsNothing(string body)
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        var answer = await RunAsync(services, body);

        AssertRefused(answer, picktime);
    }

    // Test 10: another site's page can send these types without asking first, so they are refused.
    [TestMethod]
    [DataRow("text/plain")]
    [DataRow("application/x-www-form-urlencoded")]
    [DataRow("multipart/form-data; boundary=x")]
    [DataRow(null)]
    public async Task Run_BodyIsNotSentAsJson_Returns400AndSendsNothing(string? contentType)
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        var answer = await RunAsync(services, Body(), contentType: contentType);

        AssertRefused(answer, picktime);
    }

    // Test 36: a request that could replace the real headers is refused.
    [TestMethod]
    [DataRow("?Headers={}", "extra")]
    [DataRow("?headers=x", "extra")]
    [DataRow("", "Headers")]
    [DataRow("", "headers")]
    [DataRow("", "HEADERS")]
    public async Task Run_RequestWithItsOwnHeadersEntry_Returns400AndSendsNothing(string query, string extraField)
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        var answer = await RunAsync(services, Body(body => body[extraField] = "{}"), query: query);

        AssertRefused(answer, picktime);
    }

    // Test 11.
    [TestMethod]
    public async Task Run_31stHourIn10Minutes_Returns429UntilTheTimeIsUp()
    {
        var time = new FakeTimeProvider(TestPicktime.Now);
        var picktime = new Picktime(Taken);
        using var services = picktime.BuildServices(time);

        for (var hour = 1; hour <= 30; hour++)
        {
            var allowed = await RunAsync(services, Body(), visitor: "203.0.113.7");
            Assert.AreEqual(StatusCodes.Status200OK, allowed.Status, $"Hour {hour}. It counts, whatever its outcome.");
        }

        var refused = await RunAsync(services, Body(), visitor: "203.0.113.7");
        Assert.AreEqual(StatusCodes.Status429TooManyRequests, refused.Status);
        Assert.StartsWith("application/problem+json", refused.ContentType);
        Assert.AreEqual(30, picktime.Bookings, "Hour 31 is not sent.");

        var otherVisitor = await RunAsync(services, Body(), visitor: "198.51.100.4");
        Assert.AreEqual(StatusCodes.Status200OK, otherVisitor.Status, "Another address has its own count.");

        time.Advance(TimeSpan.FromMinutes(10));
        var later = await RunAsync(services, Body(), visitor: "203.0.113.7");
        Assert.AreEqual(StatusCodes.Status200OK, later.Status, "10 minutes later.");
    }

    // Plan section 4.2: an hour counts when it is sent to Picktime, so a refused request does not count.
    [TestMethod]
    public async Task Run_RefusedRequests_DoNotCount()
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        for (var request = 1; request <= 31; request++)
        {
            await RunAsync(services, Body(body => body["hour"] = 6));
        }

        var answer = await RunAsync(services, Body());

        Assert.AreEqual(StatusCodes.Status200OK, answer.Status);
    }

    // The page reads fresh days after a booking, so one must not use up the other.
    [TestMethod]
    public async Task Run_FreshReadsAreUsedUp_StillBooks()
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();
        var freshReads = services.GetRequiredKeyedService<FairUseLimit>(FairUseLimit.FreshReads);
        while (freshReads.TryUse("203.0.113.7"))
        {
        }

        var answer = await RunAsync(services, Body(), visitor: "203.0.113.7");

        Assert.AreEqual(StatusCodes.Status200OK, answer.Status);
    }

    // Test 36: false entries before Azure's two do not give a visitor a new count.
    [TestMethod]
    public async Task Run_VisitorSendsFalseAddresses_StaysInOneCount()
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        for (var hour = 1; hour <= 31; hour++)
        {
            await RunAsync(services, Body(), visitor: $"192.0.2.{hour}, 203.0.113.7:{50000 + hour}");
        }

        Assert.AreEqual(30, picktime.Bookings);
    }

    // Test 36: requests with no usable address share one count.
    [TestMethod]
    public async Task Run_RequestsWithNoUsableAddress_ShareOneCount()
    {
        var picktime = new Picktime(Booked);
        using var services = picktime.BuildServices();

        for (var hour = 1; hour <= 31; hour++)
        {
            await RunAsync(services, Body(), visitor: hour % 2 == 0 ? null : $"not-an-address-{hour}");
        }

        Assert.AreEqual(30, picktime.Bookings);
    }

    // Test 12: for each outcome, and when the limit is reached. BookingServiceTests has the details in Picktime's answer.
    [TestMethod]
    [DataRow(HttpStatusCode.OK, Booked)]
    [DataRow(HttpStatusCode.OK, Taken)]
    [DataRow(HttpStatusCode.Unauthorized, Refused)]
    [DataRow(HttpStatusCode.BadGateway, "")]
    public async Task Run_AnyOutcomeAndTheLimit_LogsNoDetailsAndNoAddress(HttpStatusCode picktimeStatus, string picktimeBody)
    {
        var picktime = new Picktime(picktimeBody, picktimeStatus);
        using var services = picktime.BuildServices();

        for (var hour = 1; hour <= 31; hour++)
        {
            await RunAsync(services, Body(), visitor: "203.0.113.7");
        }

        var log = string.Join('\n', services.GetFakeLogCollector().GetSnapshot().Select(record => $"{record.Message} {record.Exception}"));
        Assert.Contains("Booking.", log);
        Assert.Contains("Fair-use limit reached.", log);
        foreach (var detail in new[] { "Robin", "Sample", "example.com", "invented-scan-token", "203.0.113.7" })
        {
            Assert.DoesNotContain(detail, log, StringComparison.OrdinalIgnoreCase);
        }
    }

    // Test 34: the hour may be booked, so its line must be in the log.
    [TestMethod]
    public async Task Run_ArcherClosesThePageDuringTheBooking_CarriesOnAndLogsTheOutcome()
    {
        using var page = new CancellationTokenSource();
        using var bookingStarted = new SemaphoreSlim(0);
        var picktimeAnswer = new TaskCompletionSource<HttpResponseMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        using var services = TestPicktime.BuildServices((_, ct) =>
        {
            bookingStarted.Release();

            return picktimeAnswer.Task.WaitAsync(ct);
        });

        var running = RunAsync(services, Body(), ct: page.Token);
        Assert.IsTrue(await bookingStarted.WaitAsync(WaitLimit), "The booking was sent.");
        await page.CancelAsync();
        picktimeAnswer.SetResult(TestPicktime.Json(Booked));
        await running.WaitAsync(WaitLimit);

        var line = services.GetFakeLogCollector().GetSnapshot().Single(record => record.Message.StartsWith("Booking.", StringComparison.Ordinal));
        Assert.AreEqual("Booked", line.GetStructuredStateValue("Outcome"));
    }

    private static void AssertRefused(Answer answer, Picktime picktime)
    {
        Assert.AreEqual(StatusCodes.Status400BadRequest, answer.Status);
        Assert.StartsWith("application/problem+json", answer.ContentType);
        Assert.DoesNotContain("Robin", answer.Body);
        Assert.AreEqual(0, picktime.Bookings, "Nothing reaches Picktime.");
    }

    /// <summary>
    /// The example in plan section 3.3, with a change when the test needs one.
    /// </summary>
    private static string Body(Action<JsonObject>? change = null)
    {
        var body = new JsonObject
        {
            ["date"] = "2026-12-22",
            ["hour"] = 17,
            ["target"] = "2a",
            ["firstName"] = "Robin",
            ["lastName"] = "Sample",
            ["email"] = "robin@example.com",
        };
        change?.Invoke(body);

        return body.ToJsonString();
    }

    private static async Task<Answer> RunAsync(
        ServiceProvider services,
        string body,
        string query = "",
        string? contentType = "application/json",
        string? visitor = "203.0.113.7",
        CancellationToken ct = default)
    {
        var bytes = Encoding.UTF8.GetBytes(body);
        var httpContext = TestHttp.CreateContext();
        httpContext.Request.Method = HttpMethods.Post;
        httpContext.Request.QueryString = new QueryString(query);
        httpContext.Request.ContentType = contentType;
        httpContext.Request.ContentLength = bytes.Length;
        httpContext.Request.Body = new MemoryStream(bytes);

        var context = new FakeFunctionContext(httpContext)
        {
            BindingData = visitor is null ? [] : TestPicktime.ForwardedFor(visitor),
        };

        // As the host does it, so that the function gets the limit for bookings.
        var function = ActivatorUtilities.CreateInstance<BookingsFunction>(services);
        var result = await function.Run(httpContext.Request, context, ct);
        var answer = await TestHttp.ExecuteAsync(result, httpContext);

        return new Answer(httpContext.Response.StatusCode, httpContext.Response.ContentType, answer);
    }

    private sealed record Answer(int Status, string? ContentType, string Body);

    /// <summary>
    /// Gives every booking the same answer, and counts them.
    /// </summary>
    private sealed class Picktime(string body, HttpStatusCode status = HttpStatusCode.OK)
    {
        private int _bookings;

        public int Bookings => _bookings;

        public ServiceProvider BuildServices(FakeTimeProvider? time = null)
        {
            return TestPicktime.BuildServices(
                (_, _) =>
                {
                    Interlocked.Increment(ref _bookings);

                    return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") });
                },
                time);
        }
    }
}
