namespace PickATarget.Services;

/// <summary>
/// Picktime's answer to a read of the free hours (spec section 5.1).
/// </summary>
internal sealed record PicktimeSlotsResponse(bool Status, string? Message, IReadOnlyList<long>? Data);
