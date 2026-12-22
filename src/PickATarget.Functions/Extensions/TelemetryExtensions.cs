using Azure.Monitor.OpenTelemetry.Exporter;
using Microsoft.Azure.Functions.Worker.OpenTelemetry;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace PickATarget.Functions.Extensions;

/// <summary>
/// In Azure, the worker sends its logs to Application Insights directly through OpenTelemetry, so the named
/// placeholders of a log line reach customDimensions (plan section 5). Locally, with no connection string, the
/// worker relays its logs through the host, which prints them in the func start console.
/// </summary>
public static class TelemetryExtensions
{
    public const string ApplicationInsightsConnectionStringSettingName = "APPLICATIONINSIGHTS_CONNECTION_STRING";

    // IHttpClientFactory logs under "System.Net.Http.HttpClient.{client name}.LogicalHandler" and ".ClientHandler".
    public const string HttpClientLogCategory = "System.Net.Http.HttpClient";

    public static IServiceCollection AddWorkerTelemetry(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(configuration);

        // Each read writes 4 lines, so a week writes 256, and the daily cap in plan section 8.1 would stop the log.
        services.AddLogging(logging => logging.AddFilter(HttpClientLogCategory, LogLevel.Warning));

        // Only when the connection string is set, so a local run works without Azure. UseFunctionsWorkerDefaults
        // tells the host to stop relaying the worker's logs, so it is only used together with the exporter.
        // Without the exporter, the logs would go nowhere.
        if (!string.IsNullOrWhiteSpace(configuration[ApplicationInsightsConnectionStringSettingName]))
        {
            services.AddOpenTelemetry()
                .UseFunctionsWorkerDefaults()
                .UseAzureMonitorExporter(KeepEveryLog);
        }

        return services;
    }

    /// <summary>
    /// The exporter keeps at most 5 traces per second by default, and drops a log whose trace was not kept.
    /// Both are turned off, so that no booking is missing from the log (plan section 5).
    /// </summary>
    private static void KeepEveryLog(AzureMonitorExporterOptions options)
    {
        options.SamplingRatio = 1.0f;
        options.TracesPerSecond = null;

        // Logs no longer depend on the trace sampler, even if a sampler is set later through the OTEL_TRACES_SAMPLER settings.
        options.EnableTraceBasedLogsSampler = false;
    }
}
