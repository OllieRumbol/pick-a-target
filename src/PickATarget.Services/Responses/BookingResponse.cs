using PickATarget.Services.Enums;

namespace PickATarget.Services.Responses;

/// <summary>
/// The answer to one booking (plan section 3.3).
/// </summary>
public sealed record BookingResponse(BookingOutcome Outcome);
