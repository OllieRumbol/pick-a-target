using Microsoft.Extensions.Options;
using PickATarget.Services.Options;

namespace PickATarget.Services.Validators;

/// <summary>
/// Stops the app at start-up when a setting is missing (plan section 2), so that a missing setting
/// cannot look like Picktime not answering.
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

        return ValidateOptionsResult.Success;
    }
}
