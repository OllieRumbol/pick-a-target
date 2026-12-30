namespace PickATarget.Services;

/// <summary>
/// A day that one caller waits for.
/// </summary>
/// <param name="Read">The read of the day, which other callers can share.</param>
/// <param name="StartedHere">True when this caller started the read. False when it joined one, or got a finished one.</param>
public sealed record JoinedDay(SharedDayRead Read, bool StartedHere);
