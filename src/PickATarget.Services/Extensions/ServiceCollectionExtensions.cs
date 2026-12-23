using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using PickATarget.Services.Options;
using PickATarget.Services.Validators;

namespace PickATarget.Services.Extensions;

/// <summary>
/// The one place where the Picktime settings, services and HTTP clients are registered.
/// The tests build the same registration from here, so that a test cannot drift from what runs.
/// </summary>
public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddPicktimeServices(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddSingleton<IValidateOptions<PicktimeOptions>, PicktimeOptionsValidator>();
        services.AddOptions<PicktimeOptions>()
            .Bind(configuration.GetSection(PicktimeOptions.SectionName))
            // A copy of the token can pick up a space or a line break at its ends. This runs before the check.
            .PostConfigure(picktime => picktime.ScanToken = picktime.ScanToken?.Trim() ?? string.Empty)
            .ValidateOnStart();

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<LondonClock>();

        // No retry handler: PicktimeClient tries a failed read once more itself, for every kind of failure in
        // plan section 4.1, including an answer with status false.
        services.AddHttpClient(PicktimeClient.ReadClientName, SetBaseAddress);

        // A booking is never sent twice, and an archer's details go to Picktime's own address only. So there is no
        // retry handler, and no redirect is followed. Cookies are off, because all archers share this client.
        services.AddHttpClient(BookingService.BookingClientName, SetBaseAddress)
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                UseCookies = false,
            });

        // Singletons, because PicktimeClient holds the limit of 16 reads at a time for the whole app,
        // SharedDays holds the reads that archers share, and each FairUseLimit holds its counts.
        services.AddSingleton<PicktimeClient>();
        services.AddSingleton<DayReader>();
        services.AddSingleton<SharedDays>();
        services.AddSingleton<WeekReader>();
        services.AddSingleton<BookingRequestValidator>();
        services.AddSingleton<BookingService>();
        services.AddKeyedSingleton<FairUseLimit>(FairUseLimit.FreshReads);
        services.AddKeyedSingleton<FairUseLimit>(FairUseLimit.Bookings);

        return services;
    }

    private static void SetBaseAddress(IServiceProvider serviceProvider, HttpClient client)
    {
        var picktime = serviceProvider.GetRequiredService<IOptions<PicktimeOptions>>().Value;
        client.BaseAddress = new Uri(picktime.BaseUrl);
    }
}
