using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.DependencyInjection;
using PickATarget.Services;
using PickATarget.Services.Requests;
using PickATarget.Services.Responses;
using PickATarget.Services.Validators;

namespace PickATarget.Functions;

/// <summary>
/// <c>POST /api/bookings</c>: books one hour (plan section 3.3).
/// Unexpected errors are handled by <see cref="Middleware.ExceptionHandlingMiddleware"/>.
/// </summary>
public sealed class BookingsFunction
{
    public const string ReasonField = "reason";
    public const string StartedReason = "started";

    // Every field is required, and none can be null.
    private static readonly JsonSerializerOptions BodyOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
    };

    private readonly BookingRequestValidator _validator;
    private readonly FairUseLimit _bookingLimit;
    private readonly BookingService _bookingService;

    public BookingsFunction(
        BookingRequestValidator validator,
        [FromKeyedServices(FairUseLimit.Bookings)] FairUseLimit bookingLimit,
        BookingService bookingService)
    {
        ArgumentNullException.ThrowIfNull(validator);
        ArgumentNullException.ThrowIfNull(bookingLimit);
        ArgumentNullException.ThrowIfNull(bookingService);

        _validator = validator;
        _bookingLimit = bookingLimit;
        _bookingService = bookingService;
    }

    // Anonymous, because anyone with the link can use the app (spec section 6.7, Access).
    [Function("Bookings")]
    public async Task<IResult> Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "bookings")] HttpRequest request,
        FunctionContext context,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(context);

        // JSON only, so that another site's page cannot book through an archer's browser (plan section 6).
        if (!request.HasJsonContentType() || VisitorAddress.HasHeadersEntry(request.Query))
        {
            return BadRequest("A booking must be JSON, and cannot have a query entry with the name Headers.");
        }

        var booking = await ReadBookingAsync(request, ct);
        if (booking is null)
        {
            return BadRequest("The body must hold date, hour, target, firstName, lastName and email, and no entry with the name Headers.");
        }

        var refusal = _validator.Validate(booking);
        if (refusal is not null)
        {
            return BadRequest(refusal.Title, refusal.HasStarted ? StartedReason : null);
        }

        // Last, because an hour counts only when it is sent to Picktime (plan section 4.2).
        if (!_bookingLimit.TryUse(VisitorAddress.Read(context)))
        {
            return Results.Problem(
                title: "Too many hours booked from one internet connection. Wait 10 minutes.",
                statusCode: StatusCodes.Status429TooManyRequests);
        }

        // The stop of a closed page is not passed on. The booking carries on to its end.
        var outcome = await _bookingService.BookAsync(booking);

        return Results.Ok(new BookingResponse(outcome));
    }

    /// <summary>
    /// Returns null when the body is not a complete booking, or could replace the headers in the trigger's data.
    /// </summary>
    private static async Task<BookingRequest?> ReadBookingAsync(HttpRequest request, CancellationToken ct)
    {
        try
        {
            using var body = await JsonDocument.ParseAsync(request.Body, cancellationToken: ct);

            if (body.RootElement.ValueKind != JsonValueKind.Object || VisitorAddress.HasHeadersEntry(body.RootElement))
            {
                return null;
            }

            return body.RootElement.Deserialize<BookingRequest>(BodyOptions);
        }
        catch (Exception exception) when (exception is JsonException or InvalidOperationException)
        {
            // A field name with half of a surrogate pair gives InvalidOperationException when it is read.
            // Not logged, because the error can hold a part of the body.
            return null;
        }
    }

    private static IResult BadRequest(string title, string? reason = null)
    {
        var extensions = reason is null ? null : new Dictionary<string, object?> { [ReasonField] = reason };

        return Results.Problem(title: title, statusCode: StatusCodes.Status400BadRequest, extensions: extensions);
    }
}
