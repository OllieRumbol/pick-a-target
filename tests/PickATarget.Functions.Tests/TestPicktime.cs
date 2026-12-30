using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using PickATarget.Services;
using PickATarget.Services.Extensions;

namespace PickATarget.Functions.Tests;

/// <summary>
/// Builds the real registration, with Picktime's answers from a stub, the clock at noon on Tuesday 22 December 2026,
/// and a log that a test can read. No request reaches Picktime.
/// </summary>
internal static class TestPicktime
{
    public static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);

    public static ServiceProvider BuildServices(Func<HttpRequestMessage, HttpResponseMessage> respond)
    {
        return BuildServices((request, _) => Task.FromResult(respond(request)));
    }

    public static ServiceProvider BuildServices(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond,
        FakeTimeProvider? time = null)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Picktime:BaseUrl"] = "https://picktime.test/",
                ["Picktime:ScanToken"] = "invented-scan-token",
            })
            .Build();

        var services = new ServiceCollection();
        services.AddFakeLogging();
        services.AddPicktimeServices(configuration);
        services.AddSingleton<TimeProvider>(time ?? new FakeTimeProvider(Now));

        // By name, because the booking client's own handler would win over a default for all clients.
        foreach (var clientName in new[] { PicktimeClient.ReadClientName, BookingService.BookingClientName })
        {
            services.AddHttpClient(clientName).ConfigurePrimaryHttpMessageHandler(() => new StubHandler(respond));
        }

        return services.BuildServiceProvider();
    }

    public static HttpResponseMessage Json(string body)
    {
        return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
    }

    /// <summary>
    /// The trigger's data for a visitor, with Azure's own proxy as the last entry.
    /// </summary>
    public static Dictionary<string, object?> ForwardedFor(string visitor)
    {
        var headers = new Dictionary<string, string> { ["X-Forwarded-For"] = $"{visitor}, 192.0.2.9:443" };

        return new Dictionary<string, object?> { ["Headers"] = JsonSerializer.Serialize(headers) };
    }

    private sealed class StubHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            return respond(request, cancellationToken);
        }
    }
}
