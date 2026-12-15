using System.Diagnostics;
using System.Management;
using System.Text.RegularExpressions;

namespace PcLockAgent;

/// <summary>
/// What the dashboard shows about this PC beyond locked or unlocked: its
/// hardware and a quick speed score, the launcher accounts signed in on it,
/// and the Steam downloads running on it.
/// </summary>
/// <remarks>
/// Read-only. Nothing here changes the PC: it answers "which PC has the
/// 3060?", "is PC-04 slower than the rest?", "which Steam account is on PC-02?"
/// and "is that game still downloading?" without walking over to look.
/// </remarks>
internal sealed class PcReport
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(2);

    private readonly AgentConfig _config;
    private readonly PlayRequestClient _client;
    private DateTime _lastUtc = DateTime.MinValue;
    private int _running;

    public PcReport(AgentConfig config, PlayRequestClient client)
    {
        _config = config;
        _client = client;
    }

    /// <summary>Accounts and downloads, every couple of minutes.</summary>
    public void SendIfDue()
    {
        if (DateTime.UtcNow - _lastUtc < Interval)
        {
            return;
        }

        _lastUtc = DateTime.UtcNow;
        Send(withBenchmark: false);
    }

    /// <summary>Everything, with a fresh speed score: the owner asked.</summary>
    public void SendBenchmark() => Send(withBenchmark: true);

    private void Send(bool withBenchmark)
    {
        if (Interlocked.Exchange(ref _running, 1) == 1)
        {
            return;
        }

        _ = Task.Run(async () =>
        {
            try
            {
                var payload = new Dictionary<string, object?>
                {
                    ["cafeId"] = _config.Heartbeat.CafeId,
                    ["stationName"] = _config.StationId,
                    ["launcherAccounts"] = LauncherAccounts(),
                    ["downloads"] = SteamDownloads(),
                };

                if (withBenchmark)
                {
                    var specs = Specs();
                    specs["cpuScore"] = CpuScore();
                    specs["testedAt"] = DateTimeOffset.UtcNow.ToString("O");
                    payload["specs"] = specs;
                    AgentLog.Info($"Benchmark: CPU score {specs["cpuScore"]}.");
                }

                await _client.PostAsync("/api/stations/report", payload).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                AgentLog.Warn($"Could not report this PC's details: {ex.Message}");
            }
            finally
            {
                Interlocked.Exchange(ref _running, 0);
            }
        });
    }

    // -----------------------------------------------------------------------
    // Hardware
    // -----------------------------------------------------------------------

    private static Dictionary<string, object?> Specs()
    {
        var specs = new Dictionary<string, object?>
        {
            ["cpu"] = First("SELECT Name FROM Win32_Processor", "Name"),
            ["cores"] = Environment.ProcessorCount,
            ["gpu"] = BestGpu(),
            ["ramGb"] = RamGb(),
            ["windows"] = First("SELECT Caption FROM Win32_OperatingSystem", "Caption"),
            ["drives"] = DriveInfo.GetDrives()
                .Where(drive => drive.DriveType == DriveType.Fixed && drive.IsReady)
                .Select(drive => new
                {
                    name = drive.Name.TrimEnd('\\'),
                    freeGb = Math.Round(drive.AvailableFreeSpace / 1e9),
                    totalGb = Math.Round(drive.TotalSize / 1e9),
                })
                .ToList(),
            ["uptimeHours"] = Math.Round(Environment.TickCount64 / 3_600_000.0, 1),
        };

        return specs;
    }

    private static string? First(string query, string property)
    {
        try
        {
            using var searcher = new ManagementObjectSearcher(query);
            foreach (var item in searcher.Get())
            {
                return item[property]?.ToString()?.Trim();
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read {property}: {ex.Message}");
        }

        return null;
    }

    /// <summary>The graphics card that is not the CPU's built-in one, when there is one.</summary>
    private static string? BestGpu()
    {
        try
        {
            using var searcher = new ManagementObjectSearcher("SELECT Name FROM Win32_VideoController");
            var names = searcher.Get().Cast<ManagementObject>()
                .Select(item => item["Name"]?.ToString()?.Trim())
                .Where(name => !string.IsNullOrWhiteSpace(name))
                .ToList();

            return names.FirstOrDefault(name => Regex.IsMatch(name!, "nvidia|geforce|radeon rx|arc a", RegexOptions.IgnoreCase))
                   ?? names.FirstOrDefault();
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read the graphics card: {ex.Message}");
            return null;
        }
    }

    private static double? RamGb()
    {
        var bytes = First("SELECT TotalPhysicalMemory FROM Win32_ComputerSystem", "TotalPhysicalMemory");
        return double.TryParse(bytes, out var value) ? Math.Round(value / 1073741824.0) : null;
    }

    /// <summary>
    /// A rough CPU score: sums of square roots for two seconds on every core.
    /// Only for comparing this café's PCs with each other, run while the PC is
    /// locked so nobody's game stutters.
    /// </summary>
    private static long CpuScore()
    {
        var until = Stopwatch.GetTimestamp() + Stopwatch.Frequency * 2;
        long total = 0;
        Parallel.For(0, Environment.ProcessorCount, _ =>
        {
            long count = 0;
            double sink = 0;
            while (Stopwatch.GetTimestamp() < until)
            {
                for (var i = 1; i < 10_000; i++) sink += Math.Sqrt(i);
                count++;
            }

            Interlocked.Add(ref total, count + (sink < 0 ? 1 : 0));
        });

        return total / 10;
    }

    // -----------------------------------------------------------------------
    // Launchers
    // -----------------------------------------------------------------------

    private static readonly Regex VdfPair = new("\"([^\"]+)\"\\s+\"([^\"]*)\"", RegexOptions.Compiled);

    /// <summary>
    /// The Steam account signed in on this PC, by account name and profile
    /// name. Never a password: Steam does not keep one where this can read it,
    /// and this would not send one if it did.
    /// </summary>
    private static List<object> LauncherAccounts()
    {
        var accounts = new List<object>();
        try
        {
            var root = InstalledGames.FindSteamRoot();
            var file = root is null ? null : Path.Combine(root, "config", "loginusers.vdf");
            if (file is null || !File.Exists(file))
            {
                return accounts;
            }

            string? account = null, persona = null;
            var recent = false;
            foreach (var line in File.ReadLines(file))
            {
                var match = VdfPair.Match(line);
                if (match.Success)
                {
                    var (key, value) = (match.Groups[1].Value, match.Groups[2].Value);
                    if (key.Equals("AccountName", StringComparison.OrdinalIgnoreCase)) account = value;
                    else if (key.Equals("PersonaName", StringComparison.OrdinalIgnoreCase)) persona = value;
                    else if (key.Equals("MostRecent", StringComparison.OrdinalIgnoreCase)) recent = value == "1";
                }
                else if (line.Trim() == "}" && account is not null)
                {
                    accounts.Add(new { launcher = "Steam", account, name = persona, current = recent });
                    account = persona = null;
                    recent = false;
                }
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read the Steam accounts: {ex.Message}");
        }

        return accounts;
    }

    /// <summary>
    /// Steam games downloading or updating, with how far along they are, from
    /// the manifests Steam keeps for each installed game.
    /// </summary>
    private static List<object> SteamDownloads()
    {
        var downloads = new List<object>();
        try
        {
            foreach (var library in InstalledGames.FindSteamLibraries())
            {
                var apps = Path.Combine(library, "steamapps");
                if (!Directory.Exists(apps))
                {
                    continue;
                }

                foreach (var manifest in Directory.EnumerateFiles(apps, "appmanifest_*.acf"))
                {
                    var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    foreach (var line in File.ReadLines(manifest))
                    {
                        var match = VdfPair.Match(line);
                        if (match.Success && !values.ContainsKey(match.Groups[1].Value))
                        {
                            values[match.Groups[1].Value] = match.Groups[2].Value;
                        }
                    }

                    // StateFlags 4 is "fully installed"; anything else with
                    // bytes still to fetch is downloading or queued.
                    _ = long.TryParse(values.GetValueOrDefault("BytesToDownload"), out var toDownload);
                    _ = long.TryParse(values.GetValueOrDefault("BytesDownloaded"), out var downloaded);
                    var flags = values.GetValueOrDefault("StateFlags");
                    if (flags == "4" || toDownload <= 0 || downloaded >= toDownload)
                    {
                        continue;
                    }

                    downloads.Add(new
                    {
                        launcher = "Steam",
                        appId = values.GetValueOrDefault("appid"),
                        name = values.GetValueOrDefault("name"),
                        downloadedMb = downloaded / 1_000_000,
                        totalMb = toDownload / 1_000_000,
                    });
                }
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read Steam downloads: {ex.Message}");
        }

        return downloads;
    }
}
