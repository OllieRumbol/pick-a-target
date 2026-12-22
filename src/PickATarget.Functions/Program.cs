using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.Hosting;
using PickATarget.Functions.Extensions;
using PickATarget.Functions.Middleware;
using PickATarget.Services.Extensions;

var builder = FunctionsApplication.CreateBuilder(args);

builder.ConfigureFunctionsWebApplication();

// After ConfigureFunctionsWebApplication, so that the HTTP context is there for the middleware.
// The headers come first, so that the error answer from the next middleware carries them too.
builder.UseMiddleware<ResponseHeadersMiddleware>();
builder.UseMiddleware<ExceptionHandlingMiddleware>();

builder.Services.AddWorkerTelemetry(builder.Configuration);
builder.Services.AddPicktimeServices(builder.Configuration);

builder.Build().Run();
