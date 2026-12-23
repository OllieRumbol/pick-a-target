using System.Globalization;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;

namespace PickATarget.Services.Tests;

/// <summary>
/// Test 1 (plan section 7.2): the read is sent with every parameter, for the right London day.
/// </summary>
[TestClass]
public sealed class ReadRequestTests
{
    // Test 1. 23:30 UTC on 30 June is 00:30 on 1 July in London, so a read for the UTC day would be wrong.
    [TestMethod]
    public async Task ReadWeekAsync_EveryRead_SendsEveryParameterOfSpec51ForItsLondonDay()
    {
        var now = new DateTimeOffset(2027, 6, 30, 23, 30, 0, TimeSpan.Zero);
        var time = new FakeTimeProvider(now);
        var handler = new StubHttpMessageHandler((request, _) =>
            Task.FromResult(StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17))));
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        var expectedReads =
            from offset in Enumerable.Range(0, 8)
            from halfTarget in Club.HalfTargets
            select (halfTarget, date: new DateOnly(2027, 7, 1).AddDays(offset));
        var requests = handler.Requests;
        Assert.HasCount(64, requests);

        foreach (var (halfTarget, date) in expectedReads)
        {
            var dateAndTime = date.ToString("yyyyMMdd", CultureInfo.InvariantCulture) + "0000";
            var request = requests.Single(sent =>
                sent.RequestUri!.Query.Contains($"schedulerId={halfTarget.SchedulerId}&dateAndTime={dateAndTime}", StringComparison.Ordinal));

            var expectedUri =
                "https://picktime.test/endpoint/1.0.0/ia/slots"
                + $"?schedulerId={halfTarget.SchedulerId}"
                + $"&dateAndTime={dateAndTime}"
                + $"&endDate={date.AddDays(1).ToString("yyyyMMdd", CultureInfo.InvariantCulture)}0000"
                + "&locationId=dd0a2b7e-dc32-4100-b3a0-362621c944bc"
                + "&accountId=4fcc15b7-663d-4320-9d23-bc1f8fc0b669"
                + "&duration=60"
                + "&slot=60"
                + "&eventType=resource"
                + "&offBooking=false"
                + "&isSpecificLink=false"
                + "&serviceClassId="
                + "&timezone=Europe%2FLondon"
                + "&v3=true"
                + "&withFullDays=true"
                + $"&_={now.ToUnixTimeMilliseconds()}";
            Assert.AreEqual(HttpMethod.Get, request.Method, $"{halfTarget.Name} on {date}");
            Assert.AreEqual(expectedUri, request.RequestUri!.AbsoluteUri, $"{halfTarget.Name} on {date}");
        }
    }

    // Spec section 5.1: a read needs no token, so it sends none. Every extra header is one more thing that can change.
    [TestMethod]
    public async Task ReadWeekAsync_EveryRead_SendsNoHeaders()
    {
        var time = new FakeTimeProvider(new DateTimeOffset(2026, 12, 22, 12, 0, 0, TimeSpan.Zero));
        var handler = new StubHttpMessageHandler((request, _) =>
            Task.FromResult(StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17))));
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        foreach (var request in handler.Requests)
        {
            Assert.IsEmpty(request.Headers, request.RequestUri!.Query);
        }
    }
}
