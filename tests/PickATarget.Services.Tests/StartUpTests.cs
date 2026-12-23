using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using PickATarget.Services.Extensions;

namespace PickATarget.Services.Tests;

/// <summary>
/// Test 13 (plan sections 2 and 7.2): the app does not start without Picktime's address or the token.
/// The host is built from the real registration.
/// </summary>
[TestClass]
public sealed class StartUpTests
{
    private const string BaseUrl = "https://www.picktime.com/";
    private const string ScanToken = "invented-scan-token";

    [TestMethod]
    [DataRow(null, DisplayName = "Missing")]
    [DataRow("", DisplayName = "Empty")]
    [DataRow("www.picktime.com", DisplayName = "Not a full address")]
    [DataRow("ftp://www.picktime.com/", DisplayName = "Not a web address")]
    public async Task StartAsync_BaseUrlNotAWebAddress_DoesNotStart(string? baseUrl)
    {
        using var host = BuildHost(baseUrl, ScanToken);

        var exception = await Assert.ThrowsExactlyAsync<OptionsValidationException>(() => host.StartAsync());

        Assert.Contains("Picktime__BaseUrl", exception.Message);
    }

    [TestMethod]
    [DataRow("https://www.picktime.com/", DisplayName = "Picktime")]
    [DataRow("http://localhost:7072/", DisplayName = "The fake Picktime")]
    public async Task StartAsync_BaseUrlIsAWebAddress_Starts(string baseUrl)
    {
        using var host = BuildHost(baseUrl, ScanToken);

        await host.StartAsync();
        await host.StopAsync();
    }

    // The message names the setting, and never repeats the token.
    [TestMethod]
    [DataRow(null, DisplayName = "Missing")]
    [DataRow("", DisplayName = "Empty")]
    [DataRow(" ", DisplayName = "Blank")]
    [DataRow("invented-scan-token\n", DisplayName = "A line break at the end")]
    [DataRow("invented scan token", DisplayName = "Spaces")]
    [DataRow("invented-scan-tökén", DisplayName = "Letters that a header cannot hold")]
    public async Task StartAsync_TokenMissingOrNotAHeaderValue_DoesNotStart(string? scanToken)
    {
        using var host = BuildHost(BaseUrl, scanToken);

        var exception = await Assert.ThrowsExactlyAsync<OptionsValidationException>(() => host.StartAsync());

        Assert.Contains("Picktime__ScanToken", exception.Message);
        Assert.DoesNotContain("invented", exception.Message);
    }

    private static IHost BuildHost(string? baseUrl, string? scanToken)
    {
        var builder = new HostApplicationBuilder(new HostApplicationBuilderSettings { DisableDefaults = true });
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Picktime:BaseUrl"] = baseUrl,
            ["Picktime:ScanToken"] = scanToken,
        });
        builder.Services.AddPicktimeServices(builder.Configuration);

        return builder.Build();
    }
}
