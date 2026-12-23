using System.Collections.Immutable;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;

namespace PickATarget.Functions.Tests;

/// <summary>
/// The parts of a <see cref="FunctionContext"/> that the middleware and the functions read: the function name,
/// the cancellation token, the trigger's data, and the HTTP context for an HTTP function.
/// </summary>
internal sealed class FakeFunctionContext : FunctionContext
{
    // The key that ASP.NET Core integration uses to store the HTTP context, and that GetHttpContext() reads.
    // The same key as in PicktimeAutomation, checked there in Microsoft.Azure.Functions.Worker.Extensions.Http.AspNetCore 2.1.1.
    private const string HttpContextKey = "HttpRequestContext";

    private readonly CancellationToken _cancellationToken;

    public FakeFunctionContext(HttpContext? httpContext = null, CancellationToken cancellationToken = default)
    {
        _cancellationToken = cancellationToken;

        if (httpContext is not null)
        {
            Items[HttpContextKey] = httpContext;
        }
    }

    public override string InvocationId => "fake-invocation";

    public override string FunctionId => "fake-function";

    public override FunctionDefinition FunctionDefinition { get; } = new FakeFunctionDefinition();

    public override IDictionary<object, object> Items { get; set; } = new Dictionary<object, object>();

    public override CancellationToken CancellationToken => _cancellationToken;

    // The middleware does not read it. The base class needs a value.
    public override IServiceProvider InstanceServices { get; set; } = null!;

    public override TraceContext TraceContext => throw new NotSupportedException();

    /// <summary>
    /// The trigger's data, as the host sends it. Only the visitor's address is read from it.
    /// </summary>
    public IReadOnlyDictionary<string, object?> BindingData { get; init; } = new Dictionary<string, object?>();

    public override BindingContext BindingContext => new FakeBindingContext(BindingData);

    public override Microsoft.Azure.Functions.Worker.RetryContext RetryContext => throw new NotSupportedException();

    public override IInvocationFeatures Features => throw new NotSupportedException();

    private sealed class FakeBindingContext(IReadOnlyDictionary<string, object?> bindingData) : BindingContext
    {
        public override IReadOnlyDictionary<string, object?> BindingData => bindingData;
    }

    private sealed class FakeFunctionDefinition : FunctionDefinition
    {
        public override ImmutableArray<FunctionParameter> Parameters => [];

        public override string PathToAssembly => string.Empty;

        public override string EntryPoint => string.Empty;

        public override string Id => "fake-function";

        public override string Name => "FakeFunction";

        public override IImmutableDictionary<string, BindingMetadata> InputBindings => ImmutableDictionary<string, BindingMetadata>.Empty;

        public override IImmutableDictionary<string, BindingMetadata> OutputBindings => ImmutableDictionary<string, BindingMetadata>.Empty;
    }
}
