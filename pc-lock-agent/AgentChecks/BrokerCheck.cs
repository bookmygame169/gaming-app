using System.Net;
using MQTTnet;
using MQTTnet.Server;
using PcLockAgent;

internal static class BrokerCheck
{
    public static async Task Run()
    {
        // Run a private loopback broker, with no station credentials or commands.
        using var probe = new System.Net.Sockets.TcpListener(IPAddress.Loopback, 0);
        probe.Start();
        var port = ((IPEndPoint)probe.LocalEndpoint).Port;
        probe.Stop();
        var options = new MqttServerOptionsBuilder().WithDefaultEndpoint()
            .WithDefaultEndpointBoundIPAddress(IPAddress.Loopback)
            .WithDefaultEndpointBoundIPV6Address(IPAddress.IPv6Loopback)
            .WithDefaultEndpointPort(port).Build();
        using var broker = new MqttFactory().CreateMqttServer(options);
        int attempts = 0;
        broker.InterceptingSubscriptionAsync += args =>
        {
            if (args.TopicFilter.Topic.Contains("/test/") && Interlocked.Increment(ref attempts) == 1)
                args.Response.ReasonCode = MQTTnet.Protocol.MqttSubscribeReasonCode.UnspecifiedError;
            return Task.CompletedTask;
        };
        await broker.StartAsync();
        try
        {
            var config = new AgentConfig { Heartbeat = new() { CafeId = "test" } };
            await using var service = new MqttService(config, new() { Host = "127.0.0.1", Port = port });
            var connected = new TaskCompletionSource<int>(TaskCreationOptions.RunContinuationsAsynchronously);
            var offline = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var reconnected = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            service.ConnectionChanged += (_, online) =>
            {
                if (!online) offline.TrySetResult();
                else if (offline.Task.IsCompleted) reconnected.TrySetResult();
                else connected.TrySetResult(Volatile.Read(ref attempts));
            };
            service.Start();
            if (await connected.Task.WaitAsync(TimeSpan.FromSeconds(16)) < 2 || !service.IsConnected)
                throw new InvalidOperationException("Reported online before both subscriptions succeeded.");
            Console.WriteLine("PASS retried a refused subscription before reporting online");
            await broker.StopAsync();
            await offline.Task.WaitAsync(TimeSpan.FromSeconds(8));
            await broker.StartAsync();
            await reconnected.Task.WaitAsync(TimeSpan.FromSeconds(16));
            if (!service.IsConnected || Volatile.Read(ref attempts) < 3)
                throw new InvalidOperationException("Did not resubscribe after broker restart.");
            Console.WriteLine("PASS reconnected and resubscribed after a broker restart");
        }
        finally
        {
            if (broker.IsStarted) await broker.StopAsync();
        }
    }
}
