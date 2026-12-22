using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Middleware;
using Microsoft.Extensions.Logging;

namespace PickATarget.Functions.Middleware;

/// <summary>
/// The one place where unexpected errors are handled, for every function. The caller gets Problem Details
/// with a general message, and no internal detail. The detail goes to the log.
/// </summary>
public sealed partial class ExceptionHandlingMiddleware : IFunctionsWorkerMiddleware
{
    public const string GeneralMessage = "Something went wrong in Pick a Target.";

    private readonly ILogger<ExceptionHandlingMiddleware> _logger;

    public ExceptionHandlingMiddleware(ILogger<ExceptionHandlingMiddleware> logger)
    {
        ArgumentNullException.ThrowIfNull(logger);

        _logger = logger;
    }

    public async Task Invoke(FunctionContext context, FunctionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        try
        {
            await next(context);
        }
        catch (Exception exception) when (!IsCallerCancellation(exception, context))
        {
            LogUnexpectedError(exception, context.FunctionDefinition.Name);

            // Every function here is triggered by HTTP. Without an HTTP context, the error goes to the host.
            var httpContext = context.GetHttpContext();
            if (httpContext is null)
            {
                throw;
            }

            await WriteProblemAsync(httpContext);
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Function {FunctionName} failed with an unexpected error.")]
    private partial void LogUnexpectedError(Exception exception, string functionName);

    // The caller's own cancellation, such as a closed page, is not an error.
    private static bool IsCallerCancellation(Exception exception, FunctionContext context)
    {
        return exception is OperationCanceledException && context.CancellationToken.IsCancellationRequested;
    }

    private static async Task WriteProblemAsync(HttpContext httpContext)
    {
        if (httpContext.Response.HasStarted)
        {
            return;
        }

        var problem = Results.Problem(title: GeneralMessage, statusCode: StatusCodes.Status500InternalServerError);
        await problem.ExecuteAsync(httpContext);
    }
}
