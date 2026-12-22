namespace PickATarget.Services.Responses;

/// <summary>
/// The answer of <c>GET /api/week</c>: today and the next 7 days, today first (plan section 3.3).
/// </summary>
public sealed record WeekResponse(IReadOnlyList<DayResponse> Days);
