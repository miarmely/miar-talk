using MiarTalk.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<AudioRelayService>();


var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseWebSockets();

// "audio relay service" endpoint
app.Map("/ws", async (HttpContext ctx, AudioRelayService audioRelayService) =>
{
    if (!ctx.WebSockets.IsWebSocketRequest)
    {
        ctx.Response.StatusCode = 400;
        return;
    }

    using var socket = await ctx.WebSockets.AcceptWebSocketAsync();

    await audioRelayService.HandleAsync(
        socket,
        ctx.RequestAborted);
});

app.Run();
