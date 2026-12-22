using System.Globalization;
using System.Net;
using System.Text.Json;
using PickATarget.Services.Exceptions;

namespace PickATarget.Services;

/// <summary>
/// Reads the free hours of one half-target on one day from Picktime (spec section 5.1).
/// </summary>
public sealed class PicktimeClient : IDisposable
{
    /// <summary>
    /// The HTTP client for reads. Bookings get a client of their own, so that nothing on this one can reach a booking.
    /// </summary>
    public const string ReadClientName = "PicktimeRead";

    /// <summary>
    /// Plan section 4.1: each read has 5 seconds.
    /// </summary>
    public static readonly TimeSpan ReadAttemptTimeout = TimeSpan.FromSeconds(5);

    /// <summary>
    /// Plan section 3.5: at most 16 reads at a time, for the whole copy of the app.
    /// </summary>
    public const int MaxReadsAtOnce = 16;

    // The most of Picktime's message that goes into a reason, so that a long answer cannot fill the log.
    private const int MaxMessageLength = 200;

    private const string SlotsPath = "endpoint/1.0.0/ia/slots";

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly TimeProvider _timeProvider;
    private readonly SemaphoreSlim _readSlots = new(MaxReadsAtOnce);

    public PicktimeClient(IHttpClientFactory httpClientFactory, TimeProvider timeProvider)
    {
        ArgumentNullException.ThrowIfNull(httpClientFactory);
        ArgumentNullException.ThrowIfNull(timeProvider);

        _httpClientFactory = httpClientFactory;
        _timeProvider = timeProvider;
    }

    /// <summary>
    /// Returns the free start hours, from 7 to 22, in order. Throws <see cref="PicktimeReadException"/> when both
    /// attempts fail. A read changes nothing on Picktime, so it is safe to send it twice.
    /// </summary>
    public async Task<IReadOnlyList<int>> ReadFreeHoursAsync(HalfTarget halfTarget, DateOnly date, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(halfTarget);

        try
        {
            return await ReadOnceAsync(halfTarget, date, ct);
        }
        catch (PicktimeReadException)
        {
            // Spec section 6.1 rule 5: a failed read is tried once more, and only once.
            // The second failure goes to the caller.
        }

        return await ReadOnceAsync(halfTarget, date, ct);
    }

    private async Task<IReadOnlyList<int>> ReadOnceAsync(HalfTarget halfTarget, DateOnly date, CancellationToken ct)
    {
        await _readSlots.WaitAsync(ct);
        try
        {
            // When the caller stops, the running reads give back their slots, and a waiting read can get
            // one before its own wait sees the stop. That read must not start.
            ct.ThrowIfCancellationRequested();

            var body = await GetSlotsBodyAsync(halfTarget, date, ct);

            return ParseFreeHours(body, halfTarget, date);
        }
        finally
        {
            _readSlots.Release();
        }
    }

    private async Task<string> GetSlotsBodyAsync(HalfTarget halfTarget, DateOnly date, CancellationToken ct)
    {
        // The 5 seconds start once the read has a slot, so that waiting for a slot does not use them up.
        using var attemptTimeout = new CancellationTokenSource(ReadAttemptTimeout, _timeProvider);
        using var attemptToken = CancellationTokenSource.CreateLinkedTokenSource(ct, attemptTimeout.Token);

        var client = _httpClientFactory.CreateClient(ReadClientName);
        var requestUri = BuildSlotsRequestUri(halfTarget, date);

        try
        {
            using var response = await client.GetAsync(requestUri, attemptToken.Token);

            if (response.StatusCode != HttpStatusCode.OK)
            {
                throw Failure(halfTarget, date, $"HTTP {(int)response.StatusCode}");
            }

            return await response.Content.ReadAsStringAsync(attemptToken.Token);
        }
        catch (HttpRequestException exception)
        {
            throw Failure(halfTarget, date, "a network error", exception);
        }
        catch (OperationCanceledException exception) when (!ct.IsCancellationRequested)
        {
            // Only the caller's token means "stop". Anything else that cancels the read is a timeout.
            throw Failure(halfTarget, date, "no answer within 5 seconds", exception);
        }
    }

    /// <summary>
    /// Builds the read with every parameter in spec section 5.1, in the same order.
    /// </summary>
    private string BuildSlotsRequestUri(HalfTarget halfTarget, DateOnly date)
    {
        var cacheBuster = _timeProvider.GetUtcNow().ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture);

        var parameters = new List<KeyValuePair<string, string>>
        {
            new("schedulerId", halfTarget.SchedulerId),
            new("dateAndTime", PicktimeTimestamp.StartOfDay(date)),
            new("endDate", PicktimeTimestamp.StartOfDay(date.AddDays(1))),
            new("locationId", Club.LocationId),
            new("accountId", Club.AccountId),
            new("duration", "60"),
            new("slot", "60"),
            new("eventType", "resource"),
            new("offBooking", "false"),
            new("isSpecificLink", "false"),
            new("serviceClassId", string.Empty),
            new("timezone", "Europe/London"),
            new("v3", "true"),
            new("withFullDays", "true"),
            new("_", cacheBuster),
        };

        var query = string.Join("&", parameters.Select(parameter => $"{parameter.Key}={Uri.EscapeDataString(parameter.Value)}"));

        return $"{SlotsPath}?{query}";
    }

    /// <summary>
    /// Anything but a clear answer is a failed read, so that a failed read can never look like a fully booked day
    /// (spec section 6.1 rule 6).
    /// </summary>
    private static IReadOnlyList<int> ParseFreeHours(string body, HalfTarget halfTarget, DateOnly date)
    {
        PicktimeSlotsResponse? slots;
        try
        {
            slots = JsonSerializer.Deserialize<PicktimeSlotsResponse>(body, JsonSerializerOptions.Web);
        }
        catch (JsonException exception)
        {
            throw Failure(halfTarget, date, "an answer that could not be read", exception);
        }

        if (slots is null)
        {
            throw Failure(halfTarget, date, "an empty answer");
        }

        if (!slots.Status)
        {
            throw Failure(halfTarget, date, $"status false: {Shorten(slots.Message)}");
        }

        if (slots.Data is null)
        {
            throw Failure(halfTarget, date, "an answer with no data");
        }

        var freeHours = new SortedSet<int>();

        foreach (var value in slots.Data)
        {
            if (!PicktimeTimestamp.TryParse(value, out var startTime))
            {
                throw Failure(halfTarget, date, $"a start time that is not a date: {value}");
            }

            // Only the hours of this day that the page shows (spec section 6.1 rule 1).
            var isShownHour = DateOnly.FromDateTime(startTime) == date
                && startTime.Minute == 0
                && startTime.Hour is >= Club.FirstHour and <= Club.LastHour;

            if (isShownHour)
            {
                freeHours.Add(startTime.Hour);
            }
        }

        return [.. freeHours];
    }

    public void Dispose()
    {
        _readSlots.Dispose();
    }

    private static PicktimeReadException Failure(HalfTarget halfTarget, DateOnly date, string reason, Exception? innerException = null)
    {
        var message = string.Create(CultureInfo.InvariantCulture, $"{halfTarget.Name} on {date:yyyy-MM-dd}: {reason}");

        return innerException is null
            ? new PicktimeReadException(message)
            : new PicktimeReadException(message, innerException);
    }

    private static string Shorten(string? message)
    {
        if (string.IsNullOrEmpty(message))
        {
            return "no message";
        }

        return message.Length > MaxMessageLength ? message[..MaxMessageLength] : message;
    }
}
