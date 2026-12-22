using System.Collections.Concurrent;
using System.Net;
using System.Text;

namespace PickATarget.Services.Tests;

/// <summary>
/// Answers every request from a function that the test gives, so that no request reaches Picktime.
/// It records each request. Up to 16 reads run at once, so the record is safe for many threads.
/// </summary>
internal sealed class StubHttpMessageHandler(
    Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
{
    private readonly ConcurrentQueue<HttpRequestMessage> _requests = new();

    public IReadOnlyList<HttpRequestMessage> Requests => [.. _requests];

    public static HttpResponseMessage Json(string body, HttpStatusCode statusCode = HttpStatusCode.OK)
    {
        return new HttpResponseMessage(statusCode)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json"),
        };
    }

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        _requests.Enqueue(request);

        return respond(request, cancellationToken);
    }
}
