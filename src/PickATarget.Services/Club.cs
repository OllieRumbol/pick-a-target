namespace PickATarget.Services;

/// <summary>
/// The club's ids on Picktime (spec section 5.4). They are public, and spec section 8 assumes that
/// they do not change, so they are constants and not settings (plan section 2).
/// </summary>
public static class Club
{
    public const string AccountId = "4fcc15b7-663d-4320-9d23-bc1f8fc0b669";

    public const string LocationId = "dd0a2b7e-dc32-4100-b3a0-362621c944bc";

    /// <summary>
    /// The 8 half-targets, in the order 1a to 4b.
    /// </summary>
    public static IReadOnlyList<HalfTarget> HalfTargets { get; } =
    [
        new("1a", "bb60b337-b8ad-4ac5-bf53-2a7a7eec345d"),
        new("1b", "ee03040a-c176-4c72-9219-12c1488f9591"),
        new("2a", "4b085024-7204-4293-9bf8-c4c65e1044b7"),
        new("2b", "48fcab1d-9b0b-4e2f-a539-b3d00364a0b5"),
        new("3a", "81f2dd0e-b8e5-4703-8ad6-6238cdf27282"),
        new("3b", "801cd1fc-aa49-44cb-8c19-7c511a8f2505"),
        new("4a", "611d086a-0cc7-419d-b40b-e73bc71add6c"),
        new("4b", "23c8f151-9003-4154-887d-44951ce474c2"),
    ];

    /// <summary>
    /// The first and last start hours of a day, in London time (spec section 2).
    /// </summary>
    public const int FirstHour = 7;

    public const int LastHour = 22;
}
