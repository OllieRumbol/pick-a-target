namespace PickATarget.Services;

/// <summary>
/// The parts of Picktime's answer to a booking that this app reads (spec section 5.2). The rest can hold a name
/// and an email. <c>Status</c> can be null, so that an answer without it cannot look like a refusal.
/// </summary>
internal sealed record PicktimeBookingResponse(bool? Status, string? Message);
