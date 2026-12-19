using System.Collections.Concurrent;
using System.Net.WebSockets;

namespace MiarTalk.Api.Services;

public sealed class AudioRelayService
{
    private readonly ConcurrentDictionary<Guid, Client> _clients = new();


    public async Task HandleAsync(
        WebSocket socket,
        CancellationToken cancellationToken)
    {
        var client = AddClient(socket);

        await ListenAsync(
            client,
            cancellationToken);
    }


    private Client AddClient(
        WebSocket socket)
    {
        var client = new Client(socket);

        _clients.TryAdd(
            client.Id,
            client);

        Console.WriteLine($"Connected: {client.Id}");

        return client;
    }

    private void RemoveClient(
        Client client)
    {
        _clients.TryRemove(client.Id, out _);

        client.Socket.Abort();

        Console.WriteLine($"Disconnected: {client.Id}");
    }

    private async Task BroadcastAsync(
        Client sender,
        ReadOnlyMemory<byte> message,
        CancellationToken cancellationToken)
    {
        var otherClients = _clients.Where(c => c.Key != sender.Id);

        foreach (var (_, otherClient) in otherClients)
        {
            // prevent concurrent "SendAsync" operations on the same WebSocket.
            await otherClient.SendLock.WaitAsync(cancellationToken);

            // send message
            try
            {
                if (otherClient.Socket.State == WebSocketState.Open)
                {
                    await otherClient.Socket.SendAsync(
                        message,
                        WebSocketMessageType.Binary,
                        true,
                        cancellationToken);
                }
            }
            catch (WebSocketException)
            {
                otherClient.Socket.Abort();
            }
            finally
            {
                otherClient.SendLock.Release();
            }
        }
    }

    /// <summary>
    /// Listen socket of the client.
    /// Client can broadcast own message or it can take messages from others.
    /// </summary>
    private async Task ListenAsync(
        Client client,
        CancellationToken cancellationToken)
    {
        var buffer = new byte[4096];  // 4KiB, byte[] == uint8[]

        try
        {
            while (client.Socket.State == WebSocketState.Open)
            {
                // receive message
                var result = await client.Socket.ReceiveAsync(
                    buffer,
                    cancellationToken);

                if (result.MessageType == WebSocketMessageType.Close) break;


                // broadcast
                if (result.MessageType == WebSocketMessageType.Binary)
                    await BroadcastAsync(
                        client,
                        buffer.AsMemory(0, result.Count),
                        cancellationToken);

            }
        }
        catch (OperationCanceledException) { }
        catch (WebSocketException) { }
        finally
        {
            RemoveClient(client);
        }
    }

    private sealed record Client(
        WebSocket Socket)
    {
        public Guid Id { get; } = Guid.NewGuid();
        public SemaphoreSlim SendLock { get; } = new(1, 1);
    }
}
