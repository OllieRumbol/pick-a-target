namespace PickATarget.Services;

/// <summary>
/// Why a booking request is refused before anything is sent to Picktime (plan section 6, Input checks).
/// </summary>
/// <param name="Title">What is wrong. It never repeats what the archer typed.</param>
/// <param name="HasStarted">True when the hour has started. The page has its own words for that.</param>
public sealed record BookingRefusal(string Title, bool HasStarted = false);
