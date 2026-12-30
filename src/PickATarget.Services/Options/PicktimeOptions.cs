namespace PickATarget.Services.Options;

/// <summary>
/// The <c>Picktime</c> settings (plan section 2). In Azure and in <c>local.settings.json</c> they are written
/// with two underscores, such as <c>Picktime__BaseUrl</c>.
/// </summary>
public sealed class PicktimeOptions
{
    public const string SectionName = "Picktime";

    /// <summary>
    /// Picktime's address. Locally it is the fake Picktime, so that a local run cannot reach the real one.
    /// </summary>
    public string BaseUrl { get; set; } = string.Empty;

    /// <summary>
    /// A secret. The token that a booking needs (spec section 5.3). Never log it.
    /// </summary>
    public string ScanToken { get; set; } = string.Empty;
}
