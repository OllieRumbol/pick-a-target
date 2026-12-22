using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.Hosting;
using PickATarget.Functions.Middleware;
using PickATarget.Services.Extensions;

var builder = FunctionsApplication.CreateBuilder(args);

builder.ConfigureFunctionsWebApplication();

// After ConfigureFunctionsWebApplication, so that the HTTP context is there for the middleware.
builder.UseMiddleware<ExceptionHandlingMiddleware>();

builder.Services.AddPicktimeServices(builder.Configuration);

builder.Build().Run();
