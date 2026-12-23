using System.Globalization;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;

namespace PickATarget.Services.Tests;

/// <summary>
/// Test 9 (plan section 7.2): the 8 days are right just before and after London midnight, and in the weeks
/// when the clocks change (spec section 6.8).
/// </summary>
[TestClass]
public sealed class LondonDayTests
{
    // Test 9. Each row is the time in UTC, and the first day that London shows then.
    [TestMethod]
    [DataRow("2026-12-21T23:59:59Z", "2026-12-21", DisplayName = "Winter, just before midnight")]
    [DataRow("2026-12-22T00:00:00Z", "2026-12-22", DisplayName = "Winter, at midnight")]
    [DataRow("2027-07-01T22:59:59Z", "2027-07-01", DisplayName = "Summer, just before midnight")]
    [DataRow("2027-07-01T23:00:00Z", "2027-07-02", DisplayName = "Summer, at midnight")]
    [DataRow("2027-03-27T23:59:59Z", "2027-03-27", DisplayName = "The night the clocks go forward, before midnight")]
    [DataRow("2027-03-28T00:00:00Z", "2027-03-28", DisplayName = "The night the clocks go forward, at midnight")]
    [DataRow("2027-10-30T22:59:59Z", "2027-10-30", DisplayName = "The night the clocks go back, before midnight")]
    [DataRow("2027-10-30T23:00:00Z", "2027-10-31", DisplayName = "The night the clocks go back, at midnight")]
    public async Task ReadWeekAsync_NearLondonMidnight_ReadsAndReturnsThe8LondonDays(string utcNow, string expectedToday)
    {
        var time = new FakeTimeProvider(DateTimeOffset.Parse(utcNow, CultureInfo.InvariantCulture));
        var handler = new StubHttpMessageHandler((request, _) =>
            Task.FromResult(StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17))));
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        var today = DateOnly.ParseExact(expectedToday, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        var expectedDays = Enumerable.Range(0, 8).Select(today.AddDays).ToArray();
        CollectionAssert.AreEqual(expectedDays, week.Days.Select(day => day.Date).ToArray());
        CollectionAssert.AreEquivalent(expectedDays, handler.Requests.Select(request => SlotsRead.From(request).Date).Distinct().ToArray());
    }

    // Test 9, spec section 6.8: hours stay in London time when the clocks change. 17:00 is still 17:00.
    [TestMethod]
    [DataRow("2027-03-25T12:00:00Z", "2027-03-28", DisplayName = "The week the clocks go forward")]
    [DataRow("2027-10-28T12:00:00Z", "2027-10-31", DisplayName = "The week the clocks go back")]
    public async Task ReadWeekAsync_WeekWithAClockChange_KeepsTheLondonHoursOnEveryDay(string utcNow, string changeDay)
    {
        var time = new FakeTimeProvider(DateTimeOffset.Parse(utcNow, CultureInfo.InvariantCulture));
        var handler = new StubHttpMessageHandler((request, _) =>
            Task.FromResult(StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(7, 17, 22))));
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.Contains(DateOnly.ParseExact(changeDay, "yyyy-MM-dd", CultureInfo.InvariantCulture), week.Days.Select(day => day.Date));
        foreach (var day in week.Days)
        {
            CollectionAssert.AreEqual(new[] { 7, 17, 22 }, day.Free!["1a"].ToArray(), $"{day.Date}");
        }
    }
}
