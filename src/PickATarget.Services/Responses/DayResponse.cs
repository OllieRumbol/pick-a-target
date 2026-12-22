namespace PickATarget.Services.Responses;

/// <summary>
/// One day of the week (plan section 3.3).
/// </summary>
/// <param name="Date">The day, in London time.</param>
/// <param name="Loaded">False when any half-target could not be read for the day (spec section 6.1 rule 6).</param>
/// <param name="Free">The free start hours of each of the 8 half-targets. Null when the day is not loaded.</param>
public sealed record DayResponse(DateOnly Date, bool Loaded, IReadOnlyDictionary<string, IReadOnlyList<int>>? Free);
