using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.Extensions.Time.Testing;

namespace PickATarget.Services.Tests;

/// <summary>
/// Tests 7, 8 and 33 (plan section 7.2): how archers share the reads of the week, and how a day is read again.
/// </summary>
[TestClass]
public sealed class SharedWeekTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Today = new(2026, 12, 22);
    private static readonly DateOnly FreshDay = new(2026, 12, 24);

    private static readonly TimeSpan WaitLimit = TimeSpan.FromSeconds(10);

    // Test 7
    [TestMethod]
    public async Task ReadWeekAsync_20CallersWithin45Seconds_Cause64ReadsAndThen64MoreAfter45Seconds()
    {
        var time = new FakeTimeProvider(Now);
        var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            // A real wait, so that the first 10 callers all ask while the reads run.
            await Task.Delay(TimeSpan.FromMilliseconds(20), ct);

            return StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17));
        });
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        await ReadManyAsync(reader, callers: 10);
        time.Advance(TimeSpan.FromSeconds(44.9));
        await ReadManyAsync(reader, callers: 10);

        Assert.HasCount(64, handler.Requests, "All 20 callers share one set of reads.");

        time.Advance(TimeSpan.FromSeconds(0.1));
        await ReadManyAsync(reader, callers: 20);

        Assert.HasCount(128, handler.Requests, "After 45 seconds, the next 20 callers share a new set.");
    }

    // Plan section 3.5: the 45 seconds start with the read, not when it ends, so that the grid stays inside 60 seconds.
    [TestMethod]
    public async Task ReadWeekAsync_ReadTook4Seconds_IsSharedFor45SecondsFromItsStart()
    {
        var time = new FakeTimeProvider(Now);
        var isFirstWeek = true;
        var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            if (isFirstWeek)
            {
                await Task.Delay(TimeSpan.FromSeconds(1), time, ct);
            }

            return StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17));
        });
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        // 64 reads of 1 second, 16 at a time.
        var firstWeek = reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        await TestServices.AdvanceUntilDoneAsync(time, firstWeek, TimeSpan.FromMilliseconds(250), TimeSpan.FromSeconds(20));
        isFirstWeek = false;
        Assert.IsGreaterThanOrEqualTo(TimeSpan.FromSeconds(4), time.GetUtcNow() - Now);

        time.Advance(Now.AddSeconds(45) - time.GetUtcNow());
        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.HasCount(128, handler.Requests);
    }

    // Plan section 3.5: a failed day is never kept. The days that loaded still are.
    [TestMethod]
    public async Task ReadWeekAsync_ADayFailed_TheNextCallerReadsOnlyThatDayAgain()
    {
        var failingDay = Today.AddDays(3);
        var isFailing = true;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            var read = SlotsRead.From(request);
            var response = isFailing && read == new SlotsRead("2a", failingDay)
                ? StubHttpMessageHandler.Json("{}", HttpStatusCode.BadGateway)
                : StubHttpMessageHandler.Json(read.FreeAnswer(17));

            return Task.FromResult(response);
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var failedWeek = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        isFailing = false;
        var requestsBefore = handler.Requests.Count;
        var nextWeek = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.IsFalse(failedWeek.Days[3].Loaded);
        Assert.IsTrue(nextWeek.Days.All(day => day.Loaded));
        var newReads = handler.Requests.Skip(requestsBefore).Select(SlotsRead.From).ToArray();
        Assert.HasCount(8, newReads);
        Assert.IsTrue(newReads.All(read => read.Date == failingDay));
    }

    // Test 8. The fresh day's first half-target waits for the test, so that three reads of that day overlap.
    // The first read of the day answers 10, the second 11 and the third 12.
    [TestMethod]
    public async Task ReadWeekAsync_TwoFreshReadsDuringASharedRead_EachStartsItsOwnAndTheNewestStaysShared()
    {
        var picktime = new WaitingPicktime(read => read == new SlotsRead("1a", FreshDay));
        var handler = new StubHttpMessageHandler(picktime.RespondAsync);
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        var fresh = new HashSet<DateOnly> { FreshDay };

        var sharedRead = reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        await picktime.WaitForWaitingReadsAsync(1);
        var firstFreshRead = reader.ReadWeekAsync(fresh, CancellationToken.None);
        await picktime.WaitForWaitingReadsAsync(2);
        var secondFreshRead = reader.ReadWeekAsync(fresh, CancellationToken.None);
        await picktime.WaitForWaitingReadsAsync(3);

        // The newest read is shared at once, while it still runs.
        var laterCaller = reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        // The newest ends first, and the oldest last.
        picktime.Answer(2);
        Assert.AreEqual(12, FreeHour(await secondFreshRead));
        Assert.AreEqual(12, FreeHour(await laterCaller));
        picktime.Answer(1);
        Assert.AreEqual(11, FreeHour(await firstFreshRead));
        picktime.Answer(0);
        Assert.AreEqual(10, FreeHour(await sharedRead));

        var lastCaller = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        Assert.AreEqual(12, FreeHour(lastCaller), "An older read that ends last does not replace the newer one.");

        foreach (var day in handler.Requests.Select(SlotsRead.From).GroupBy(read => read.Date))
        {
            var expectedReads = day.Key == FreshDay ? 3 * 8 : 8;
            Assert.AreEqual(expectedReads, day.Count(), $"{day.Key}");
        }
    }

    // Plan section 3.3: a day outside the 8 is ignored.
    [TestMethod]
    public async Task ReadWeekAsync_FreshDayOutsideTheWeek_ReadsNothingAgain()
    {
        var handler = AnswerAtOnce();
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        var week = await reader.ReadWeekAsync(new HashSet<DateOnly> { Today.AddDays(-1), Today.AddDays(8) }, CancellationToken.None);

        Assert.HasCount(8, week.Days);
        Assert.HasCount(64, handler.Requests);
    }

    // Test 33: the caller that started the reads stops, and another caller waits for the same days.
    [TestMethod]
    public async Task ReadWeekAsync_CallerStopsWhileAnotherWaits_TheReadsGoOnForTheOther()
    {
        var picktime = new WaitingPicktime(read => read.HalfTargetName == "1a");
        var handler = new StubHttpMessageHandler(picktime.RespondAsync);
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        using var caller = new CancellationTokenSource();

        var stoppedRead = reader.ReadWeekAsync(TestServices.NoFreshDays, caller.Token);
        var otherRead = reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        await picktime.WaitForWaitingReadsAsync(8);
        await caller.CancelAsync();
        await Assert.ThrowsAsync<OperationCanceledException>(() => stoppedRead);
        picktime.AnswerAll();
        var week = await otherRead;

        Assert.IsTrue(week.Days.All(day => day.Loaded));
        Assert.HasCount(64, handler.Requests);
        Assert.IsEmpty(picktime.StoppedReads);
    }

    // Test 33: the other caller has a fresh read of one day, so nobody waits for the older read of that day.
    [TestMethod]
    public async Task ReadWeekAsync_CallerStopsWhileAnotherHasAFreshDay_StopsOnlyTheOlderReadOfThatDay()
    {
        var picktime = new WaitingPicktime(read => read.HalfTargetName == "1a");
        var handler = new StubHttpMessageHandler(picktime.RespondAsync);
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        using var caller = new CancellationTokenSource();

        var stoppedRead = reader.ReadWeekAsync(TestServices.NoFreshDays, caller.Token);
        await picktime.WaitForWaitingReadsAsync(8);
        var otherRead = reader.ReadWeekAsync(new HashSet<DateOnly> { FreshDay }, CancellationToken.None);
        await picktime.WaitForWaitingReadsAsync(9);
        await caller.CancelAsync();
        await Assert.ThrowsAsync<OperationCanceledException>(() => stoppedRead);
        picktime.AnswerAll();
        var week = await otherRead;

        Assert.IsTrue(week.Days.All(day => day.Loaded));
        Assert.AreEqual(new SlotsRead("1a", FreshDay), picktime.StoppedReads.Single());
        Assert.HasCount(64 + 8, handler.Requests);

        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        Assert.HasCount(64 + 8, handler.Requests, "The newer read of the day is still shared after the older one stopped.");
    }

    // A stopped read must not be shared, or the next archer would get its failure.
    [TestMethod]
    public async Task ReadWeekAsync_TheOnlyCallerStopped_TheNextCallerStartsNewReads()
    {
        var picktime = new WaitingPicktime(read => read.HalfTargetName == "1a");
        var handler = new StubHttpMessageHandler(picktime.RespondAsync);
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        using var caller = new CancellationTokenSource();

        var stoppedRead = reader.ReadWeekAsync(TestServices.NoFreshDays, caller.Token);
        await picktime.WaitForWaitingReadsAsync(8);
        await caller.CancelAsync();
        await Assert.ThrowsAsync<OperationCanceledException>(() => stoppedRead);
        picktime.AnswerAll();
        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.HasCount(8, picktime.StoppedReads);
        Assert.IsTrue(week.Days.All(day => day.Loaded));
        Assert.HasCount(2 * 64, handler.Requests);
    }

    // A read does not end at the moment it is stopped. A caller that comes in between must not join it.
    [TestMethod]
    public async Task ReadWeekAsync_AStoppedReadHasNotEndedYet_TheNextCallerDoesNotJoinIt()
    {
        var picktime = new WaitingPicktime(read => read == new SlotsRead("1a", FreshDay), ignoresStop: true);
        var handler = new StubHttpMessageHandler(picktime.RespondAsync);
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        using var caller = new CancellationTokenSource();

        var stoppedRead = reader.ReadWeekAsync(TestServices.NoFreshDays, caller.Token);
        await picktime.WaitForWaitingReadsAsync(1);
        await caller.CancelAsync();
        await Assert.ThrowsAsync<OperationCanceledException>(() => stoppedRead);
        var nextRead = reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        await picktime.WaitForWaitingReadsAsync(2);
        picktime.AnswerAll();
        var week = await nextRead;

        Assert.IsTrue(week.Days.All(day => day.Loaded));
    }

    // A caller that stops after its days have loaded leaves them for the others.
    [TestMethod]
    public async Task ReadWeekAsync_CallerStopsAfterSomeDaysLoaded_ThoseDaysAreStillShared()
    {
        var picktime = new WaitingPicktime(read => read == new SlotsRead("1a", FreshDay));
        var handler = new StubHttpMessageHandler(picktime.RespondAsync);
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        using var caller = new CancellationTokenSource();

        var stoppedRead = reader.ReadWeekAsync(TestServices.NoFreshDays, caller.Token);
        await picktime.WaitForWaitingReadsAsync(1);
        await WaitUntilAsync(() => handler.Requests.Count == 64);
        await caller.CancelAsync();
        await Assert.ThrowsAsync<OperationCanceledException>(() => stoppedRead);
        picktime.AnswerAll();
        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.HasCount(64 + 8, handler.Requests);
    }

    // Plan section 5: one line for each week read from Picktime, with the days that were read.
    [TestMethod]
    public async Task ReadWeekAsync_SharedAndFreshCallers_LogOnlyTheDaysTheyReadFromPicktime()
    {
        using var provider = TestServices.Build(AnswerAtOnce(), new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        await reader.ReadWeekAsync(new HashSet<DateOnly> { FreshDay }, CancellationToken.None);

        var daysRead = WeekReaderLines(provider)
            .Select(record => record.GetStructuredStateValue("DaysRead"))
            .ToArray();
        CollectionAssert.AreEqual(new[] { "8", "1" }, daysRead);
    }

    // Plan sections 4.1 and 5: the reason of a failed read is logged, also when the archer who started it has gone.
    [TestMethod]
    public async Task ReadWeekAsync_TheStarterStopsWhileAnotherWaits_TheFailedReadsAreStillLogged()
    {
        var picktime = new WaitingPicktime(read => read.HalfTargetName == "1a");
        var handler = new StubHttpMessageHandler((request, ct) => SlotsRead.From(request).HalfTargetName == "2a"
            ? Task.FromResult(StubHttpMessageHandler.Json("{}", HttpStatusCode.BadGateway))
            : picktime.RespondAsync(request, ct));
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();
        using var starter = new CancellationTokenSource();

        var stoppedRead = reader.ReadWeekAsync(TestServices.NoFreshDays, starter.Token);
        var otherRead = reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);
        await picktime.WaitForWaitingReadsAsync(8);
        await starter.CancelAsync();
        await Assert.ThrowsAsync<OperationCanceledException>(() => stoppedRead);
        picktime.AnswerAll();
        await otherRead;

        // The line is written just after the reads end, and not by the caller that still waits.
        await WaitUntilAsync(() => WeekReaderLines(provider).Any());
        var line = WeekReaderLines(provider).Single();
        Assert.AreEqual("8", line.GetStructuredStateValue("DaysRead"));
        Assert.AreEqual("8", line.GetStructuredStateValue("DaysNotLoaded"));
        Assert.AreEqual("2a on 2026-12-22: HTTP 502", line.GetStructuredStateValue("FirstReason"));
    }

    private static IEnumerable<FakeLogRecord> WeekReaderLines(IServiceProvider provider)
    {
        return provider.GetFakeLogCollector().GetSnapshot().Where(record => record.Category == typeof(WeekReader).FullName);
    }

    private static StubHttpMessageHandler AnswerAtOnce()
    {
        return new StubHttpMessageHandler((request, _) =>
            Task.FromResult(StubHttpMessageHandler.Json(SlotsRead.From(request).FreeAnswer(17))));
    }

    private static async Task ReadManyAsync(WeekReader reader, int callers)
    {
        // On the thread pool, so that the callers really ask at the same time.
        var weeks = await Task.WhenAll(Enumerable.Range(0, callers)
            .Select(_ => Task.Run(() => reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None))));

        Assert.IsTrue(weeks.SelectMany(week => week.Days).All(day => day.Loaded));
    }

    private static int FreeHour(Responses.WeekResponse week)
    {
        return week.Days.Single(day => day.Date == FreshDay).Free!["1a"].Single();
    }

    private static async Task WaitUntilAsync(Func<bool> condition)
    {
        using var limit = new CancellationTokenSource(WaitLimit);

        while (!condition())
        {
            await Task.Delay(5, limit.Token);
        }
    }

    /// <summary>
    /// A Picktime that holds back its answer to some reads until the test asks for it. It answers the others at once.
    /// The first read that it holds back answers with 10 as the free hour, the second with 11, and so on.
    /// </summary>
    private sealed class WaitingPicktime(Func<SlotsRead, bool> holdsBack, bool ignoresStop = false)
    {
        private readonly Lock _lock = new();
        private readonly List<TaskCompletionSource> _heldBack = [];
        private readonly List<SlotsRead> _stoppedReads = [];
        private bool _answersAll;

        public IReadOnlyList<SlotsRead> StoppedReads
        {
            get
            {
                lock (_lock)
                {
                    return [.. _stoppedReads];
                }
            }
        }

        public async Task<HttpResponseMessage> RespondAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var read = SlotsRead.From(request);
            if (!holdsBack(read))
            {
                return StubHttpMessageHandler.Json(read.FreeAnswer(17));
            }

            var answer = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            int index;
            lock (_lock)
            {
                index = _heldBack.Count;
                _heldBack.Add(answer);

                if (_answersAll)
                {
                    answer.SetResult();
                }
            }

            try
            {
                await answer.Task.WaitAsync(ignoresStop ? CancellationToken.None : ct);
            }
            catch (OperationCanceledException)
            {
                lock (_lock)
                {
                    _stoppedReads.Add(read);
                }

                throw;
            }

            return StubHttpMessageHandler.Json(read.FreeAnswer(Math.Min(10 + index, 22)));
        }

        public void Answer(int index)
        {
            lock (_lock)
            {
                _heldBack[index].SetResult();
            }
        }

        public void AnswerAll()
        {
            lock (_lock)
            {
                _answersAll = true;
                _heldBack.ForEach(answer => answer.TrySetResult());
            }
        }

        public Task WaitForWaitingReadsAsync(int count)
        {
            return WaitUntilAsync(() =>
            {
                lock (_lock)
                {
                    return _heldBack.Count >= count;
                }
            });
        }
    }
}
