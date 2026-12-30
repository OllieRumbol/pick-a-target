using Microsoft.Extensions.Options;
using PickATarget.Services.Options;

namespace PickATarget.Services.Validators;

/// <summary>
/// Stops the app at start-up when a setting is missing (plan section 2), so that a missing setting
/// cannot look like Picktime not answering, or refusing a booking.
/// </summary>
public sealed class PicktimeOptionsValidator : IValidateOptions<PicktimeOptions>
{
    public ValidateOptionsResult Validate(string? name, PicktimeOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        // http is allowed for the fake Picktime on the owner's PC and in CI.
        var isWebAddress = Uri.TryCreate(options.BaseUrl, UriKind.Absolute, out var baseUrl)
            && (baseUrl.Scheme == Uri.UriSchemeHttps || baseUrl.Scheme == Uri.UriSchemeHttp);

        if (!isWebAddress)
        {
            return ValidateOptionsResult.Fail("Picktime__BaseUrl must be set to an http or https address, such as https://www.picktime.com/.");
        }

        if (!IsHeaderValue(options.ScanToken))
        {
            return ValidateOptionsResult.Fail("Picktime__ScanToken must be set to the token from the club's booking page. It cannot hold a space, a line break or a letter that is not ASCII.");
        }

        return ValidateOptionsResult.Success;
    }

    /// <summary>
    /// The token goes into a header. .NET cannot send a line break or a letter that is not ASCII, and a space
    /// inside the token means a damaged copy. Each one would make every booking fail.
    /// </summary>
    private static bool IsHeaderValue(string token)
    {
        return !string.IsNullOrEmpty(token) && token.All(character => character is > ' ' and <= '~');
    }
}
