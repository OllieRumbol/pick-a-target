using PickATarget.Services.Responses;

namespace PickATarget.Services;

/// <summary>
/// The result of reading one day, with the first reason when the day is not loaded.
/// </summary>
public sealed record DayRead(DayResponse Response, string? FailureReason);
