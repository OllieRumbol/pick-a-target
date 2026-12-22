using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using PickATarget.Services.Extensions;

namespace PickATarget.Services.Tests;

/// <summary>
/// Plan section 2: the app does not start without Picktime's address. The host is built from the real registration.
/// </summary>
[TestClass]
public sealed class StartUpTests
{
    [TestMethod]
    [DataRow(null, DisplayName = "Missing")]
    [DataRow("", DisplayName = "Empty")]
    [DataRow("www.picktime.com", DisplayName = "Not a full address")]
    [DataRow("ftp://www.picktime.com/", DisplayName = "Not a web address")]
    public async Task StartAsync_BaseUrlNotAWebAddress_DoesNotStart(string? baseUrl)
    {
        using var host = BuildHost(baseUrl);

        var exception = await Assert.ThrowsExactlyAsync<OptionsValidationException>(() => host.StartAsync());

        Assert.Contains("Picktime__BaseUrl", exception.Message);
    }

    [TestMethod]
    [DataRow("https://www.picktime.com/", DisplayName = "Picktime")]
    [DataRow("http://localhost:7072/", DisplayName = "The fake Picktime")]
    public async Task StartAsync_BaseUrlIsAWebAddress_Starts(string baseUrl)
    {
        using var host = BuildHost(baseUrl);

        await host.StartAsync();
        await host.StopAsync();
    }

    private static IHost BuildHost(string? baseUrl)
    {
        var builder = new HostApplicationBuilder(new HostApplicationBuilderSettings { DisableDefaults = true });
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Picktime:BaseUrl"] = baseUrl });
        builder.Services.AddPicktimeServices(builder.Configuration);

        return builder.Build();
    }
}
