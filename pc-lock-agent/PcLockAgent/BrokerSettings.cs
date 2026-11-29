using System.Net.Http.Headers;
using System.Text.Json;

namespace PcLockAgent;

/// <summary>
/// Asks the website which MQTT broker to use - and the café's current staff
/// exit code - and remembers the answer.
/// </summary>
/// <remarks>
/// The broker used to be fixed into each PC at enrolment. That held until the
/// broker itself was retired (HiveMQ Cloud Serverless, 31 December 2026) and
/// moving meant visiting every machine. Now the website is the one place that
/// says where the PCs connect: change it there, and each PC follows on its
/// next check.
/// <para>
/// The answer is remembered so a PC that starts while the site is unreachable
/// still goes to the current broker, not to whatever it was enrolled with.
/// The copy sits in the customer's own folder, so they could edit it - which
/// gets them nowhere: commands are signed by the website, and a PC pointed at a
/// broker of somebody's choosing simply hears nothing it will obey.
/// </para>
/// </remarks>
/// <summary>
/// What one check of the website returned.
/// </summary>
/// <param name="Mqtt">Where to connect, or null if the answer was unusable.</param>
/// <param name="ExitCodeKnown">
/// Whether the answer said anything about the exit code. False for a site older
/// than this build or a database hiccup - the code on hand is then kept, rather
/// than taken to mean "removed".
/// </param>
/// <param name="ExitPasswordHash">The café's exit code hash; null when it has none.</param>
internal sealed record StationSettings(
    AgentConfig.MqttConfig? Mqtt,
    bool ExitCodeKnown,
    string? ExitPasswordHash);

internal static class BrokerSettings
{
    private static string CacheFile => Path.Combine(AgentPaths.DataFolder, "broker-cache.json");

    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(15) };

    /// <summary>The broker last heard from the website, or null.</summary>
    public static AgentConfig.MqttConfig? LoadCached()
    {
        try
        {
            if (!File.Exists(CacheFile))
            {
                return null;
            }

            var cached = JsonSerializer.Deserialize<AgentConfig.MqttConfig>(File.ReadAllText(CacheFile));
            return IsUsable(cached) ? cached : null;
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read the remembered broker: {ex.Message}");
            return null;
        }
    }

    /// <summary>
    /// The broker the website says to use right now, or null if it could not
    /// be asked. Remembered on success.
    /// </summary>
    public static async Task<StationSettings?> FetchAsync(AgentConfig config)
    {
        var heartbeat = config.Heartbeat;
        if (string.IsNullOrWhiteSpace(heartbeat.Url)
            || string.IsNullOrWhiteSpace(heartbeat.Token)
            || string.IsNullOrWhiteSpace(heartbeat.CafeId))
        {
            return null;
        }

        try
        {
            var origin = new Uri(heartbeat.Url).GetLeftPart(UriPartial.Authority);
            var url = $"{origin}/api/stations/broker"
                + $"?cafeId={Uri.EscapeDataString(heartbeat.CafeId)}"
                + $"&stationName={Uri.EscapeDataString(config.StationId)}";

            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", heartbeat.Token);

            using var response = await Http.SendAsync(request).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode)
            {
                // 404 from a site older than this build is normal for a while
                // after an update; anything else is worth a line.
                AgentLog.Info($"Broker check: HTTP {(int)response.StatusCode}. Keeping the current broker.");
                return null;
            }

            var body = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
            using var document = JsonDocument.Parse(body);

            var root = document.RootElement;

            AgentConfig.MqttConfig? broker = null;
            if (root.TryGetProperty("mqtt", out var mqtt))
            {
                broker = JsonSerializer.Deserialize<AgentConfig.MqttConfig>(mqtt.GetRawText());
                if (IsUsable(broker))
                {
                    Remember(broker!);
                }
                else
                {
                    AgentLog.Warn("Broker check returned settings that cannot be used. Keeping the current broker.");
                    broker = null;
                }
            }

            var exitCodeKnown = root.TryGetProperty("exitPasswordHash", out var hashElement)
                && hashElement.ValueKind is JsonValueKind.String or JsonValueKind.Null;
            var exitHash = exitCodeKnown && hashElement.ValueKind == JsonValueKind.String
                ? hashElement.GetString()
                : null;

            return new StationSettings(broker, exitCodeKnown, string.IsNullOrWhiteSpace(exitHash) ? null : exitHash);
        }
        catch (Exception ex)
        {
            AgentLog.Info($"Broker check failed ({ex.Message}). Keeping the current broker.");
            return null;
        }
    }

    private static bool IsUsable(AgentConfig.MqttConfig? broker) =>
        broker is not null
        && !string.IsNullOrWhiteSpace(broker.Host)
        && broker.Port is > 0 and < 65536;

    private static void Remember(AgentConfig.MqttConfig broker)
    {
        try
        {
            var existing = LoadCached();
            if (existing is not null && existing.SameAs(broker))
            {
                return;
            }

            File.WriteAllText(CacheFile, JsonSerializer.Serialize(broker));
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not remember the broker: {ex.Message}");
        }
    }
}
