using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.Extensions.Time.Testing;

namespace PickATarget.Services.Tests;

/// <summary>
/// Test 6 (plan section 7.2), and the rest of plan section 4.1: how the week is read and put together.
/// </summary>
[TestClass]
public sealed class WeekReaderTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Today = new(2026, 12, 22);

    private static readonly string[] HalfTargetNames = ["1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b"];

    // Test 6
    [TestMethod]
    public async Task ReadWeekAsync_OneHalfTargetFailsOnOneDay_ThatDayIsNotLoadedAndTheOther7Load()
    {
        var failingRead = new SlotsRead("2a", Today.AddDays(3));
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            var read = SlotsRead.From(request);
            var response = read == failingRead
                ? StubHttpMessageHandler.Json("{}", HttpStatusCode.BadGateway)
                : StubHttpMessageHandler.Json(read.FreeAnswer(17));

            return Task.FromResult(response);
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.HasCount(8, week.Days);
        var notLoaded = week.Days[3];
        Assert.IsFalse(notLoaded.Loaded);
        Assert.IsNull(notLoaded.Free, "A day that is not loaded shows no hours as free or booked (spec section 6.1 rule 6).");

        foreach (var day in week.Days.Where(day => day != notLoaded))
        {
            Assert.IsTrue(day.Loaded, $"{day.Date}");
            CollectionAssert.AreEqual(HalfTargetNames, day.Free!.Keys.ToArray(), $"{day.Date}");
        }
    }

    // Plan section 3.3: today first, then the next 7 days, each with all 8 half-targets and their start hours.
    [TestMethod]
    public async Task ReadWeekAsync_EveryReadWorks_Returns8DaysFromTodayWithTheFreeHoursOfEachHalfTarget()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            var read = SlotsRead.From(request);
            var hours = read.HalfTargetName == "1b" ? Array.Empty<int>() : [7, 8, read.Date.Day % 10 + 10];

            return Task.FromResult(StubHttpMessageHandler.Json(read.FreeAnswer(hours)));
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        CollectionAssert.AreEqual(
            Enumerable.Range(0, 8).Select(Today.AddDays).ToArray(),
            week.Days.Select(day => day.Date).ToArray());

        foreach (var day in week.Days)
        {
            Assert.IsTrue(day.Loaded);
            CollectionAssert.AreEqual(HalfTargetNames, day.Free!.Keys.ToArray());
            CollectionAssert.AreEqual(new[] { 7, 8, day.Date.Day % 10 + 10 }, day.Free["2a"].ToArray(), $"{day.Date}");
            Assert.IsEmpty(day.Free["1b"], "No free hour: every hour is booked or past.");
        }
    }

    // Spec section 6.1 rule 1: the page shows 07:00 to 22:00 of each day, so other start times are left out.
    [TestMethod]
    public async Task ReadWeekAsync_AnswerHasOtherStartTimes_KeepsOnlyTheDaysHoursFrom7To22InOrder()
    {
        const string Answer = """
            { "status": true, "message": "Success",
              "data": [202612222200, 202612221700, 202612220700, 202612220600, 202612222300, 202612221730, 202612230700, 202612221700] }
            """;
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(StubHttpMessageHandler.Json(Answer)));
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        CollectionAssert.AreEqual(new[] { 7, 17, 22 }, week.Days[0].Free!["1a"].ToArray());
    }

    // A number that is not a date means that Picktime's answer has changed, so the day is not trusted.
    [TestMethod]
    public async Task ReadWeekAsync_StartTimeIsNotADate_TheDayIsNotLoaded()
    {
        const string Answer = """{ "status": true, "message": "Success", "data": [202612221700, 202613221700] }""";
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            var read = SlotsRead.From(request);
            var body = read == new SlotsRead("4b", Today) ? Answer : read.FreeAnswer(17);

            return Task.FromResult(StubHttpMessageHandler.Json(body));
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.IsFalse(week.Days[0].Loaded);
        Assert.IsTrue(week.Days[1].Loaded);
    }

    // Plan section 4.1: the reason is logged, and the line has no address, token or personal detail to give.
    [TestMethod]
    public async Task ReadWeekAsync_ADayIsNotLoaded_LogsOneWarningWithTheFirstReason()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            var read = SlotsRead.From(request);
            var response = read == new SlotsRead("3b", Today.AddDays(5))
                ? StubHttpMessageHandler.Json("{}", HttpStatusCode.ServiceUnavailable)
                : StubHttpMessageHandler.Json(read.FreeAnswer(17));

            return Task.FromResult(response);
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        var record = WeekReaderLines(provider).Single();
        Assert.AreEqual(LogLevel.Warning, record.Level);
        Assert.AreEqual("8", record.GetStructuredStateValue("DaysRead"));
        Assert.AreEqual("1", record.GetStructuredStateValue("DaysNotLoaded"));
        Assert.AreEqual("3b on 2026-12-27: HTTP 503", record.GetStructuredStateValue("FirstReason"));
    }

    [TestMethod]
    public async Task ReadWeekAsync_EveryDayLoads_LogsOneInformationLine()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
            Task.FromResult(StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17))));
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        var record = WeekReaderLines(provider).Single();
        Assert.AreEqual(LogLevel.Information, record.Level);
        Assert.AreEqual("8", record.GetStructuredStateValue("DaysRead"));
        Assert.AreEqual("0", record.GetStructuredStateValue("DaysNotLoaded"));
        Assert.IsNotNull(record.GetStructuredStateValue("ElapsedMs"));
    }

    // Plan section 3.5: at most 16 reads at a time, so that Picktime does not get all 64 at once.
    [TestMethod]
    public async Task ReadWeekAsync_64Reads_SendsAtMost16AtATime()
    {
        var readsNow = 0;
        var mostAtOnce = 0;
        var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            var current = Interlocked.Increment(ref readsNow);
            InterlockedMax(ref mostAtOnce, current);

            // A real wait, so that the reads overlap. The fake clock does not move, so no read times out.
            await Task.Delay(TimeSpan.FromMilliseconds(30), ct);
            Interlocked.Decrement(ref readsNow);

            return StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17));
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.AreEqual(16, mostAtOnce);
        Assert.IsTrue(week.Days.All(day => day.Loaded));
    }

    // Plan section 4.1: the whole week has 20 seconds. The days still being read then are not loaded,
    // and the others are returned. Two archers at once, with answers of 4 seconds, need about 32 seconds.
    [TestMethod]
    public async Task ReadWeekAsync_20SecondsEndBeforeEveryRead_ReturnsAtThe20SecondsWithTheUnreadDaysNotLoaded()
    {
        var time = new FakeTimeProvider(Now);
        var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(4), time, ct);

            return StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17));
        });
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        // The second archer has just booked on every day, so it does not share the first one's reads.
        var allDaysFresh = Enumerable.Range(0, 8).Select(Today.AddDays).ToHashSet();
        var bothReads = Task.WhenAll(
            reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None),
            reader.ReadWeekAsync(allDaysFresh, CancellationToken.None));
        await TestServices.AdvanceUntilDoneAsync(time, bothReads, TimeSpan.FromMilliseconds(250), TimeSpan.FromSeconds(60));

        var weeks = await bothReads;
        Assert.IsLessThanOrEqualTo(TimeSpan.FromSeconds(21), time.GetUtcNow() - Now, "Both reads ended at about 20 seconds.");
        Assert.IsTrue(weeks.SelectMany(week => week.Days).Any(day => day.Loaded), "The days read in time are returned.");
        Assert.IsTrue(weeks.SelectMany(week => week.Days).Any(day => !day.Loaded), "The days not read in time are not loaded.");
        Assert.IsTrue(weeks.All(week => week.Days.Count == 8));
    }

    // Plan section 4.1: when the archer closes the page, the reads stop.
    [TestMethod]
    public async Task ReadWeekAsync_CallerStops_StopsTheReadsWithoutATry()
    {
        using var readsStarted = new SemaphoreSlim(0);
        var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            readsStarted.Release();
            await Task.Delay(Timeout.Infinite, ct);

            return StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17));
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        using var caller = new CancellationTokenSource();

        var reading = reader.ReadWeekAsync(TestServices.NoFreshDays, caller.Token);

        // Stop only when all 16 reads have reached Picktime. The reads reach it one by one,
        // so a stop after the first read could come before the others were sent.
        for (var read = 1; read <= PicktimeClient.MaxReadsAtOnce; read++)
        {
            Assert.IsTrue(await readsStarted.WaitAsync(TimeSpan.FromSeconds(10)), $"Read {read} of 16 started.");
        }

        await caller.CancelAsync();

        await Assert.ThrowsAsync<OperationCanceledException>(() => reading);
        Assert.HasCount(16, handler.Requests, "Only the first 16 reads were sent, and none was tried again.");
    }

    // The HTTP client logs lines of its own. These tests are about the week reader's line.
    private static IEnumerable<FakeLogRecord> WeekReaderLines(IServiceProvider provider)
    {
        return provider.GetFakeLogCollector().GetSnapshot().Where(record => record.Category == typeof(WeekReader).FullName);
    }

    private static void InterlockedMax(ref int target, int value)
    {
        int current;
        do
        {
            current = target;
            if (value <= current)
            {
                return;
            }
        }
        while (Interlocked.CompareExchange(ref target, value, current) != current);
    }
}
