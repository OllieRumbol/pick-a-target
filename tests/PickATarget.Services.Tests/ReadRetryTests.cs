using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;

namespace PickATarget.Services.Tests;

/// <summary>
/// Test 5 (plan section 7.2): a failed read is tried once more, and only once, through the real registration.
/// Each failure in plan section 4.1 is tried, on half-target 3b on the first day.
/// </summary>
[TestClass]
public sealed class ReadRetryTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);
    private static readonly SlotsRead FailingRead = new("3b", new DateOnly(2026, 12, 22));

    public enum Failure
    {
        ServerError,
        NotFound,
        NetworkError,
        StatusFalse,
        BodyNotJson,
        NoData,
        EmptyBody,
    }

    // Test 5: the second try works, so the day loads with the hours from the second answer.
    [TestMethod]
    [DataRow(Failure.ServerError)]
    [DataRow(Failure.NotFound)]
    [DataRow(Failure.NetworkError)]
    [DataRow(Failure.StatusFalse)]
    [DataRow(Failure.BodyNotJson)]
    [DataRow(Failure.NoData)]
    [DataRow(Failure.EmptyBody)]
    public async Task ReadWeekAsync_FirstTryFails_TriesOnceMoreAndLoadsTheDay(Failure failure)
    {
        var tries = 0;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            var read = SlotsRead.From(request);
            if (read == FailingRead && Interlocked.Increment(ref tries) == 1)
            {
                return Fail(failure);
            }

            return Task.FromResult(StubHttpMessageHandler.Json(read.FreeAnswer(18, 19)));
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.AreEqual(2, CountReads(handler, FailingRead), "The first try and one more.");
        Assert.HasCount(65, handler.Requests, "The other 63 reads are sent once.");
        Assert.IsTrue(week.Days[0].Loaded);
        CollectionAssert.AreEqual(new[] { 18, 19 }, week.Days[0].Free!["3b"].ToArray());
    }

    // Test 5: both tries fail, so there is no third try, and the day is not loaded.
    [TestMethod]
    [DataRow(Failure.ServerError)]
    [DataRow(Failure.NotFound)]
    [DataRow(Failure.NetworkError)]
    [DataRow(Failure.StatusFalse)]
    [DataRow(Failure.BodyNotJson)]
    [DataRow(Failure.NoData)]
    [DataRow(Failure.EmptyBody)]
    public async Task ReadWeekAsync_BothTriesFail_StopsAfterTheSecondTry(Failure failure)
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            var read = SlotsRead.From(request);

            return read == FailingRead ? Fail(failure) : Task.FromResult(StubHttpMessageHandler.Json(read.FreeAnswer(17)));
        });
        using var provider = TestServices.Build(handler, new FakeTimeProvider(Now));
        var reader = provider.GetRequiredService<WeekReader>();

        var week = await reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.AreEqual(2, CountReads(handler, FailingRead));
        Assert.IsFalse(week.Days[0].Loaded);
    }

    // Plan section 4.1: each read has 5 seconds. A read with no answer is stopped, and tried once more.
    [TestMethod]
    public async Task ReadWeekAsync_NoAnswerWithin5Seconds_StopsTheReadAndTriesOnceMore()
    {
        var time = new FakeTimeProvider(Now);
        using var hungReads = new SemaphoreSlim(0);
        var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            var read = SlotsRead.From(request);
            if (read == FailingRead)
            {
                hungReads.Release();

                // No answer, until the read is stopped.
                await Task.Delay(Timeout.Infinite, ct);
            }

            return StubHttpMessageHandler.Json(read.FreeAnswer(17));
        });
        using var provider = TestServices.Build(handler, time);
        var reader = provider.GetRequiredService<WeekReader>();

        var reading = reader.ReadWeekAsync(TestServices.NoFreshDays, CancellationToken.None);

        Assert.IsTrue(await hungReads.WaitAsync(TimeSpan.FromSeconds(10)), "The first try was not sent.");
        time.Advance(TimeSpan.FromMilliseconds(4999));
        Assert.AreEqual(1, CountReads(handler, FailingRead), "The read was stopped before its 5 seconds ended.");

        time.Advance(TimeSpan.FromMilliseconds(1));
        Assert.IsTrue(await hungReads.WaitAsync(TimeSpan.FromSeconds(10)), "The second try was not sent.");
        time.Advance(TimeSpan.FromSeconds(5));
        var week = await reading;

        Assert.AreEqual(2, CountReads(handler, FailingRead));
        Assert.IsFalse(week.Days[0].Loaded);
        Assert.IsTrue(week.Days[1].Loaded);
    }

    private static int CountReads(StubHttpMessageHandler handler, SlotsRead read)
    {
        return handler.Requests.Count(request => SlotsRead.From(request) == read);
    }

    private static Task<HttpResponseMessage> Fail(Failure failure)
    {
        return failure switch
        {
            Failure.ServerError => Task.FromResult(StubHttpMessageHandler.Json("{}", HttpStatusCode.InternalServerError)),
            Failure.NotFound => Task.FromResult(StubHttpMessageHandler.Json("{}", HttpStatusCode.NotFound)),
            Failure.NetworkError => Task.FromException<HttpResponseMessage>(new HttpRequestException("Connection reset")),
            Failure.StatusFalse => Task.FromResult(StubHttpMessageHandler.Json("""{ "status": false, "message": "Busy", "data": [] }""")),
            Failure.BodyNotJson => Task.FromResult(StubHttpMessageHandler.Json("<html>Busy</html>")),
            Failure.NoData => Task.FromResult(StubHttpMessageHandler.Json("""{ "status": true, "message": "Success" }""")),
            Failure.EmptyBody => Task.FromResult(StubHttpMessageHandler.Json("null")),
            _ => throw new ArgumentOutOfRangeException(nameof(failure), failure, null),
        };
    }
}
