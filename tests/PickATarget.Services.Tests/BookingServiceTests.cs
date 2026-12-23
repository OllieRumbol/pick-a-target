using System.Net;
using System.Text.Json.Nodes;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.Extensions.Time.Testing;
using PickATarget.Services.Enums;
using PickATarget.Services.Requests;

namespace PickATarget.Services.Tests;

/// <summary>
/// Tests 2, 3, 4 and 12 (plan section 7.2): what is sent to Picktime, how its answer is sorted, and what is logged.
/// Everything goes through the real registration.
/// </summary>
[TestClass]
public sealed class BookingServiceTests
{
    private const string Fixed = """{ "status": true, "message": "Appointment fixed", "data": { "id": "1", "fname": "Robin" } }""";
    private const string Overlaps = """{ "status": false, "message": "Another event or booking is overlapping with this time." }""";
    private const string BadToken = """{ "status": false, "message": "Auth token validation error" }""";

    private static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);

    // The booking in spec section 5.2, on half-target 2b.
    private static readonly BookingRequest Request = new(new DateOnly(2026, 12, 22), 17, "2b", "Robin", "Sample", "robin@example.com");

    // Test 2: the example in spec section 5.2, field for field and in the same order.
    [TestMethod]
    public async Task BookAsync_Booking_SendsTheBodyInTheSpec()
    {
        const string expected = """
            {
              "account_id": "4fcc15b7-663d-4320-9d23-bc1f8fc0b669",
              "send_sms": false,
              "location": "dd0a2b7e-dc32-4100-b3a0-362621c944bc",
              "start_date_time": 202612221700,
              "duration": 60,
              "cost": 0,
              "type": "resource",
              "resources": ["48fcab1d-9b0b-4e2f-a539-b3d00364a0b5"],
              "fname": "Robin",
              "lname": "Sample",
              "email": "robin@example.com",
              "mobile_number": "",
              "mobile_number_ext": null,
              "alt_mobile_number": "",
              "alt_number_Ext": null,
              "address": null,
              "city": null,
              "state": null,
              "zip": null,
              "notes": "",
              "birth_month_date": "month-selectDate",
              "birth_year": "",
              "booking_addnl_fields": "{\"ADDITIONAL ARCHER\":\"\"}",
              "payment_required": false,
              "timezone": "Europe/London"
            }
            """;
        var body = string.Empty;
        using var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            body = await request.Content!.ReadAsStringAsync(ct);

            return StubHttpMessageHandler.Json(Fixed);
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));

        await provider.GetRequiredService<BookingService>().BookAsync(Request);

        Assert.AreEqual(JsonNode.Parse(expected)!.ToJsonString(), JsonNode.Parse(body)!.ToJsonString());

        var sent = handler.Requests.Single();
        Assert.AreEqual(HttpMethod.Post, sent.Method);
        Assert.AreEqual($"{TestServices.BaseUrl}endpoint/1.0.0/ia/save/event", sent.RequestUri!.AbsoluteUri);
        Assert.AreEqual("application/json; charset=utf-8", sent.Content!.Headers.ContentType!.ToString());
        Assert.AreEqual(TestServices.ScanToken, sent.Headers.GetValues("scantoken").Single());
    }

    // Test 3: each answer in plan section 4.2.
    [TestMethod]
    [DataRow(HttpStatusCode.OK, Fixed, BookingOutcome.Booked)]
    [DataRow(HttpStatusCode.OK, Overlaps, BookingOutcome.Taken)]
    [DataRow(HttpStatusCode.OK, """{ "status": false, "message": "Captcha required" }""", BookingOutcome.NotBooked)]
    [DataRow(HttpStatusCode.OK, """{ "status": false }""", BookingOutcome.NotBooked)]
    [DataRow(HttpStatusCode.Unauthorized, BadToken, BookingOutcome.NotBooked)]
    [DataRow(HttpStatusCode.Forbidden, "<html>No</html>", BookingOutcome.NotBooked)]
    [DataRow(HttpStatusCode.TooManyRequests, "", BookingOutcome.NotBooked)]
    [DataRow(HttpStatusCode.InternalServerError, "", BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.ServiceUnavailable, Overlaps, BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.OK, "<html>Busy</html>", BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.OK, "", BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.OK, "null", BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.OK, """{ "message": "Appointment fixed" }""", BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.TemporaryRedirect, "", BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.NoContent, "", BookingOutcome.NotKnown)]
    [DataRow(HttpStatusCode.Accepted, Fixed, BookingOutcome.NotKnown)]
    public async Task BookAsync_PicktimeAnswers_GivesTheOutcomeAndSendsOnce(HttpStatusCode status, string body, BookingOutcome expected)
    {
        using var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(StubHttpMessageHandler.Json(body, status)));
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));

        var outcome = await provider.GetRequiredService<BookingService>().BookAsync(Request);

        Assert.AreEqual(expected, outcome);
        Assert.HasCount(1, handler.Requests);
    }

    // Tests 3 and 4: a lost connection.
    [TestMethod]
    public async Task BookAsync_NetworkError_IsNotKnownAndSentOnce()
    {
        using var handler = new StubHttpMessageHandler((_, _) => throw new HttpRequestException("Connection reset"));
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));

        var outcome = await provider.GetRequiredService<BookingService>().BookAsync(Request);

        Assert.AreEqual(BookingOutcome.NotKnown, outcome);
        Assert.HasCount(1, handler.Requests);
        Assert.AreEqual("a network error", BookingLine(provider).GetStructuredStateValue("Reason"));
    }

    // Tests 3 and 4: the booking has 25 seconds.
    [TestMethod]
    public async Task BookAsync_NoAnswerIn25Seconds_IsNotKnownAndSentOnce()
    {
        var time = new FakeTimeProvider(Now);
        using var handler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(Timeout.Infinite, ct);

            return StubHttpMessageHandler.Json(Fixed);
        });
        using var provider = TestServices.Build(handler, time);

        var booking = provider.GetRequiredService<BookingService>().BookAsync(Request);
        time.Advance(TimeSpan.FromSeconds(25) - TimeSpan.FromMilliseconds(1));
        await Task.Delay(50);
        Assert.IsFalse(booking.IsCompleted, "Just before 25 seconds.");

        time.Advance(TimeSpan.FromMilliseconds(1));
        var outcome = await booking.WaitAsync(TimeSpan.FromSeconds(10));

        Assert.AreEqual(BookingOutcome.NotKnown, outcome);
        Assert.HasCount(1, handler.Requests);
        Assert.AreEqual("25000", BookingLine(provider).GetStructuredStateValue("ElapsedMs"));
    }

    // Test 4: a redirect would send the booking again, and take the archer's details to another address.
    // A shared cookie would link one archer's booking to another's.
    [TestMethod]
    public void BookingClient_RealRegistration_FollowsNoRedirectAndKeepsNoCookies()
    {
        using var provider = TestServices.BuildWithRealHandlers();

        var handler = provider.GetRequiredService<IHttpMessageHandlerFactory>().CreateHandler(BookingService.BookingClientName);
        while (handler is DelegatingHandler delegatingHandler)
        {
            handler = delegatingHandler.InnerHandler!;
        }

        var socketsHandler = Assert.IsInstanceOfType<SocketsHttpHandler>(handler);
        Assert.IsFalse(socketsHandler.AllowAutoRedirect);
        Assert.IsFalse(socketsHandler.UseCookies);
    }

    // Plan section 5: one line for each booking, with these fields.
    [TestMethod]
    public async Task BookAsync_Booked_LogsOneLineWithTheFields()
    {
        var time = new FakeTimeProvider(Now);
        using var handler = new StubHttpMessageHandler((_, _) =>
        {
            time.Advance(TimeSpan.FromSeconds(6.5));

            return Task.FromResult(StubHttpMessageHandler.Json(Fixed));
        });
        using var provider = TestServices.Build(handler, time);

        await provider.GetRequiredService<BookingService>().BookAsync(Request);

        var line = BookingLine(provider);
        Assert.AreEqual(LogLevel.Information, line.Level);
        Assert.AreEqual("2026-12-22", line.GetStructuredStateValue("Date"));
        Assert.AreEqual("17", line.GetStructuredStateValue("Hour"));
        Assert.AreEqual("2b", line.GetStructuredStateValue("Target"));
        Assert.AreEqual("Booked", line.GetStructuredStateValue("Outcome"));
        Assert.AreEqual("200", line.GetStructuredStateValue("HttpStatus"));
        Assert.AreEqual("Appointment fixed", line.GetStructuredStateValue("Reason"));
        Assert.AreEqual("6500", line.GetStructuredStateValue("ElapsedMs"));
    }

    [TestMethod]
    public async Task BookAsync_LongMessage_IsCutTo200Characters()
    {
        var message = new string('m', 201);

        var line = await BookAndReadLineAsync(HttpStatusCode.OK, $$"""{ "status": false, "message": "{{message}}" }""", Request);

        Assert.AreEqual(message[..200], line.GetStructuredStateValue("Reason"));
    }

    // Test 12: for each outcome, with an answer that repeats every detail, in the message and outside it.
    [TestMethod]
    [DataRow(HttpStatusCode.OK, true, "Appointment fixed", "Booked")]
    [DataRow(HttpStatusCode.OK, false, "This time is overlapping", "Taken")]
    [DataRow(HttpStatusCode.OK, false, "Refused", "NotBooked")]
    [DataRow(HttpStatusCode.BadRequest, false, "Refused", "NotBooked")]
    [DataRow(HttpStatusCode.InternalServerError, false, "Failed", "NotKnown")]
    public async Task BookAsync_AnswerRepeatsTheDetails_LogsNoneOfThem(HttpStatusCode status, bool isBooked, string message, string outcome)
    {
        var details = $"Quillon Fairweather, QUILLON.F@example.com, {TestServices.ScanToken}";
        var answer = new JsonObject
        {
            ["status"] = isBooked,
            ["message"] = $"{message} for {details}.",
            ["data"] = new JsonObject { ["archer"] = details },
        };
        var request = Request with { FirstName = "Quillon", LastName = " Fairweather ", Email = "quillon.f@example.com" };

        var line = await BookAndReadLineAsync(status, answer.ToJsonString(), request);

        Assert.AreEqual(outcome, line.GetStructuredStateValue("Outcome"));
        Assert.AreEqual($"{message} for [removed] [removed], [removed], [removed].", line.GetStructuredStateValue("Reason"));

        var everything = line.Message + string.Join(' ', line.StructuredState!.Select(state => state.Value));
        foreach (var detail in new[] { "quillon", "fairweather", "example.com", TestServices.ScanToken })
        {
            Assert.DoesNotContain(detail, everything, StringComparison.OrdinalIgnoreCase);
        }
    }

    // Test 12: Picktime could write a name in another form than the archer typed.
    [TestMethod]
    [DataRow("Invalid name O&#39;Brien", "Invalid name [removed]")]
    [DataRow("Invalid name O&#x27;BRIEN", "Invalid name [removed]")]
    [DataRow("Invalid name QuillonO'Brien", "Invalid name [removed]")]
    public async Task BookAsync_AnswerHasTheNameInAnotherForm_LogsNoName(string message, string reason)
    {
        var answer = new JsonObject { ["status"] = false, ["message"] = message };
        var request = Request with { FirstName = "Quillon", LastName = "O'Brien" };

        var line = await BookAndReadLineAsync(HttpStatusCode.OK, answer.ToJsonString(), request);

        Assert.AreEqual(reason, line.GetStructuredStateValue("Reason"));
    }

    // A short name must not spoil the reason that the owner needs.
    [TestMethod]
    public async Task BookAsync_NameIsPartOfAWordInTheMessage_KeepsTheWord()
    {
        var line = await BookAndReadLineAsync(HttpStatusCode.Unauthorized, BadToken, Request with { FirstName = "Al", LastName = "Tok" });

        Assert.AreEqual(LogLevel.Warning, line.Level);
        Assert.AreEqual("Auth token validation error", line.GetStructuredStateValue("Reason"));
    }

    private static async Task<FakeLogRecord> BookAndReadLineAsync(HttpStatusCode status, string body, BookingRequest request)
    {
        using var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(StubHttpMessageHandler.Json(body, status)));
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));

        await provider.GetRequiredService<BookingService>().BookAsync(request);

        return BookingLine(provider);
    }

    /// <summary>
    /// The one line of the booking. The HTTP client's own lines are left out here, as TelemetryExtensions does in the app.
    /// </summary>
    private static FakeLogRecord BookingLine(ServiceProvider provider)
    {
        return provider.GetFakeLogCollector().GetSnapshot().Single(record => record.Category == typeof(BookingService).FullName);
    }
}
