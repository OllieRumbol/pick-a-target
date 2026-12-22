namespace PickATarget.Services;

/// <summary>
/// One of the 8 half-targets that an archer books (spec section 2).
/// </summary>
/// <param name="Name">The name the page shows, such as <c>2b</c>.</param>
/// <param name="SchedulerId">Picktime's id for it (spec section 5.4).</param>
public sealed record HalfTarget(string Name, string SchedulerId);
