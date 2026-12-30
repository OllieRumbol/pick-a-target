using System.Collections.Frozen;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using PickATarget.Services.Extensions;

namespace PickATarget.Services.Tests;

/// <summary>
/// Builds the real registration from <see cref="ServiceCollectionExtensions.AddPicktimeServices"/>.
/// Only Picktime's answers, the clock and the log are replaced.
/// </summary>
internal static class TestServices
{
    public const string BaseUrl = "https://picktime.test/";

    public const string ScanToken = "invented-scan-token";

    public static readonly IReadOnlySet<DateOnly> NoFreshDays = FrozenSet<DateOnly>.Empty;

    public static ServiceProvider Build(StubHttpMessageHandler handler, FakeTimeProvider time)
    {
        var services = CreateServices();
        services.AddSingleton<TimeProvider>(time);

        // By name, because the booking client's own handler would win over a default for all clients.
        foreach (var clientName in new[] { PicktimeClient.ReadClientName, BookingService.BookingClientName })
        {
            services.AddHttpClient(clientName).ConfigurePrimaryHttpMessageHandler(() => handler);
        }

        return services.BuildServiceProvider();
    }

    /// <summary>
    /// For a test that reads how the HTTP clients are set up. It must not send a request.
    /// </summary>
    public static ServiceProvider BuildWithRealHandlers()
    {
        return CreateServices().BuildServiceProvider();
    }

    private static ServiceCollection CreateServices()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Picktime:BaseUrl"] = BaseUrl,
                ["Picktime:ScanToken"] = ScanToken,
            })
            .Build();

        var services = new ServiceCollection();
        services.AddPicktimeServices(configuration);

        // The Functions host gives the log. Fake logging lets a test read every line.
        services.AddFakeLogging();

        return services;
    }

    /// <summary>
    /// Moves the fake clock on in small steps until the task ends, so that timers fire while the reads run.
    /// </summary>
    public static async Task AdvanceUntilDoneAsync(FakeTimeProvider time, Task task, TimeSpan step, TimeSpan limit)
    {
        var moved = TimeSpan.Zero;

        while (!task.IsCompleted && moved < limit)
        {
            time.Advance(step);
            moved += step;
            await Task.Delay(5);
        }

        await task;
    }
}
