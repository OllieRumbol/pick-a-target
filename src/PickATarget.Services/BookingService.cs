using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using PickATarget.Services.Enums;
using PickATarget.Services.Options;
using PickATarget.Services.Requests;

namespace PickATarget.Services;

/// <summary>
/// Books one hour on Picktime (spec section 5.2), sorts the answer into an outcome (plan section 4.2) and logs it.
/// The hour is sent once, and never again, because the first try may have worked (spec section 6.4 rule 3).
/// </summary>
public sealed partial class BookingService
{
    /// <summary>
    /// The HTTP client for bookings. It has no retry, no redirects and no cookies.
    /// </summary>
    public const string BookingClientName = "PicktimeBooking";

    /// <summary>
    /// Plan section 4.2: a booking has 25 seconds.
    /// </summary>
    public static readonly TimeSpan BookingTimeout = TimeSpan.FromSeconds(25);

    private const string SaveEventPath = "endpoint/1.0.0/ia/save/event";
    private const string ScanTokenHeader = "scantoken";
    private const string RemovedDetail = "[removed]";

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly PicktimeOptions _picktimeOptions;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<BookingService> _logger;

    public BookingService(
        IHttpClientFactory httpClientFactory,
        IOptions<PicktimeOptions> picktimeOptions,
        TimeProvider timeProvider,
        ILogger<BookingService> logger)
    {
        ArgumentNullException.ThrowIfNull(httpClientFactory);
        ArgumentNullException.ThrowIfNull(picktimeOptions);
        ArgumentNullException.ThrowIfNull(timeProvider);
        ArgumentNullException.ThrowIfNull(logger);

        _httpClientFactory = httpClientFactory;
        _picktimeOptions = picktimeOptions.Value;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    /// <summary>
    /// Books the hour. Check the request with <see cref="Validators.BookingRequestValidator"/> first.
    /// There is no cancellation token on purpose: when the archer closes the page, the call to Picktime carries on
    /// to its end, so that its outcome is logged (plan section 4.2).
    /// </summary>
    public async Task<BookingOutcome> BookAsync(BookingRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var startedAt = _timeProvider.GetTimestamp();
        var answer = await SendOnceAsync(request);
        var elapsed = _timeProvider.GetElapsedTime(startedAt);

        LogOutcome(request, answer, elapsed);

        return answer.Outcome;
    }

    private async Task<BookingAnswer> SendOnceAsync(BookingRequest request)
    {
        using var timeout = new CancellationTokenSource(BookingTimeout, _timeProvider);
        using var message = BuildMessage(request);
        var client = _httpClientFactory.CreateClient(BookingClientName);

        try
        {
            // This also reads the whole answer, so a connection that drops halfway ends up here too.
            using var response = await client.SendAsync(message, timeout.Token);
            var body = await ReadBodyAsync(response);

            return SortAnswer(response.StatusCode, body);
        }
        catch (HttpRequestException)
        {
            // Picktime may have the booking, even though its answer was lost.
            return new BookingAnswer(BookingOutcome.NotKnown, HttpStatus: null, "a network error");
        }
        catch (OperationCanceledException)
        {
            return new BookingAnswer(BookingOutcome.NotKnown, HttpStatus: null, "no answer within 25 seconds");
        }
    }

    private HttpRequestMessage BuildMessage(BookingRequest request)
    {
        var halfTarget = Club.HalfTargets.Single(halfTarget => halfTarget.Name == request.Target);

        var payload = new BookingPayload
        {
            StartDateTime = PicktimeTimestamp.StartOfHour(request.Date, request.Hour),
            Resources = [halfTarget.SchedulerId],
            FirstName = request.FirstName,
            LastName = request.LastName,
            Email = request.Email,
        };

        var message = new HttpRequestMessage(HttpMethod.Post, SaveEventPath)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json"),
        };
        message.Headers.Add(ScanTokenHeader, _picktimeOptions.ScanToken);

        return message;
    }

    /// <summary>
    /// Returns null when the body is not in Picktime's form. The body itself is never logged.
    /// </summary>
    private static async Task<PicktimeBookingResponse?> ReadBodyAsync(HttpResponseMessage response)
    {
        await using var body = await response.Content.ReadAsStreamAsync();

        try
        {
            return await JsonSerializer.DeserializeAsync<PicktimeBookingResponse>(body, JsonSerializerOptions.Web);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>
    /// The table in plan section 4.2. Anything that is not a clear answer is not known, because the hour may be booked.
    /// </summary>
    private static BookingAnswer SortAnswer(HttpStatusCode statusCode, PicktimeBookingResponse? body)
    {
        var httpStatus = (int)statusCode;

        if (httpStatus is >= 400 and < 500)
        {
            return new BookingAnswer(BookingOutcome.NotBooked, httpStatus, body?.Message);
        }

        if (statusCode != HttpStatusCode.OK)
        {
            return new BookingAnswer(BookingOutcome.NotKnown, httpStatus, body?.Message);
        }

        // The HTTP status is 200 for a booked hour and for a taken one, so only `status` tells them apart.
        return body?.Status switch
        {
            true => new BookingAnswer(BookingOutcome.Booked, httpStatus, body.Message),
            false when SaysTheTimeOverlaps(body.Message) => new BookingAnswer(BookingOutcome.Taken, httpStatus, body.Message),
            false => new BookingAnswer(BookingOutcome.NotBooked, httpStatus, body.Message),
            null => new BookingAnswer(BookingOutcome.NotKnown, httpStatus, "an answer that could not be read"),
        };
    }

    // Picktime's words are "Another event or booking is overlapping with this time."
    private static bool SaysTheTimeOverlaps(string? message)
    {
        return message is not null && message.Contains("overlap", StringComparison.OrdinalIgnoreCase);
    }

    private void LogOutcome(BookingRequest request, BookingAnswer answer, TimeSpan elapsed)
    {
        var level = answer.Outcome is BookingOutcome.Booked or BookingOutcome.Taken ? LogLevel.Information : LogLevel.Warning;
        var date = request.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var reason = PicktimeMessage.Shorten(RemoveDetails(answer.Reason, request));

        LogBooking(
            level,
            date,
            request.Hour,
            request.Target,
            answer.Outcome,
            answer.HttpStatus,
            reason,
            (long)elapsed.TotalMilliseconds);
    }

    /// <summary>
    /// Picktime writes the message, so it could repeat what the archer typed. The log holds no name, no email and
    /// no token (spec section 6.7, plan section 5).
    /// </summary>
    private string? RemoveDetails(string? message, BookingRequest request)
    {
        if (message is null)
        {
            return null;
        }

        // A web page's form of a name, such as O&#39;Brien, would not match what the archer typed.
        message = WebUtility.HtmlDecode(message);

        var firstName = request.FirstName.Trim();
        var lastName = request.LastName.Trim();
        string[] details = [request.Email.Trim(), firstName + lastName, firstName, lastName, _picktimeOptions.ScanToken];

        foreach (var detail in details)
        {
            // Whole words only, so that the name "Al" does not change the word "validation".
            var wholeWord = $@"(?<!\w){Regex.Escape(detail)}(?!\w)";
            message = Regex.Replace(message, wholeWord, RemovedDetail, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        }

        return message;
    }

    [LoggerMessage(
        Message = "Booking. Date={Date} Hour={Hour} Target={Target} Outcome={Outcome} HttpStatus={HttpStatus} Reason={Reason} ElapsedMs={ElapsedMs}")]
    private partial void LogBooking(
        LogLevel level,
        string date,
        int hour,
        string target,
        BookingOutcome outcome,
        int? httpStatus,
        string reason,
        long elapsedMs);

    /// <param name="HttpStatus">Null when Picktime did not answer.</param>
    /// <param name="Reason">Picktime's message, or this app's words when there is no answer to read.</param>
    private sealed record BookingAnswer(BookingOutcome Outcome, int? HttpStatus, string? Reason);
}
