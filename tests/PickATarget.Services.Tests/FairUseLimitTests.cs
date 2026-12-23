using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.Extensions.Time.Testing;

namespace PickATarget.Services.Tests;

/// <summary>
/// The count behind test 8a (plan sections 3.5 and 5): 30 uses for each address in any 10 minutes.
/// </summary>
[TestClass]
public sealed class FairUseLimitTests
{
    private const string Address = "203.0.113.7";

    private static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);

    [TestMethod]
    public void TryUse_31stUseIn10Minutes_IsRefusedForThatAddressOnly()
    {
        using var provider = TestServices.Build(NoPicktime(), new FakeTimeProvider(Now));
        var limit = provider.GetRequiredKeyedService<FairUseLimit>(FairUseLimit.FreshReads);

        for (var use = 1; use <= 30; use++)
        {
            Assert.IsTrue(limit.TryUse(Address), $"Use {use}");
        }

        Assert.IsFalse(limit.TryUse(Address));
        Assert.IsTrue(limit.TryUse("198.51.100.4"), "Another address has its own count.");
    }

    // The last 10 minutes move on with the clock, so each use is free again 10 minutes after it, not all at once.
    // A refused try is not counted, so asking again does not make the wait longer.
    [TestMethod]
    public void TryUse_10MinutesAfterTheFirstUse_OnlyTheFirstUseIsFreeAgain()
    {
        var time = new FakeTimeProvider(Now);
        using var provider = TestServices.Build(NoPicktime(), time);
        var limit = provider.GetRequiredKeyedService<FairUseLimit>(FairUseLimit.FreshReads);

        limit.TryUse(Address);
        time.Advance(TimeSpan.FromMinutes(5));
        for (var use = 2; use <= 30; use++)
        {
            limit.TryUse(Address);
        }

        time.Advance(TimeSpan.FromMinutes(5) - TimeSpan.FromMilliseconds(1));
        Assert.IsFalse(limit.TryUse(Address), "Just before 10 minutes.");

        time.Advance(TimeSpan.FromMilliseconds(1));
        Assert.IsTrue(limit.TryUse(Address), "At 10 minutes.");
        Assert.IsFalse(limit.TryUse(Address), "The other 29 uses are only 5 minutes old.");
    }

    [TestMethod]
    public void TryUse_LimitReached_LogsTheCountAndNotTheAddress()
    {
        using var provider = TestServices.Build(NoPicktime(), new FakeTimeProvider(Now));
        var limit = provider.GetRequiredKeyedService<FairUseLimit>(FairUseLimit.FreshReads);

        for (var use = 1; use <= 31; use++)
        {
            limit.TryUse(Address);
        }

        var record = provider.GetFakeLogCollector().GetSnapshot().Single();
        Assert.AreEqual(LogLevel.Warning, record.Level);
        Assert.AreEqual("30", record.GetStructuredStateValue("Count"));
        Assert.DoesNotContain(Address, record.Message);
        Assert.IsFalse(record.StructuredState!.Any(state => state.Value == Address));
    }

    private static StubHttpMessageHandler NoPicktime()
    {
        return new StubHttpMessageHandler((_, _) => throw new InvalidOperationException("The limit does not call Picktime."));
    }
}
