using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace PcLockAgent;

/// <summary>
/// Links this PC to a café: sends the setup code (and, for a café-wide code,
/// which PC this is) and saves the settings that come back.
/// </summary>
/// <remarks>
/// Shared by the setup window and by the installer, which asks for the PC
/// number and the code on its own page and then runs the agent with
/// <c>--enroll CODE NUMBER</c>, so a fresh PC is ready the moment setup ends.
/// </remarks>
internal static partial class Enrollment
{
    /// <summary>Returns null on success, or a sentence to show the person.</summary>
    public static async Task<string?> RunAsync(AgentConfig config, string code, int? pcNumber)
    {
        code = code.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(code))
            return "Enter the setup code from your dashboard.";

        if (string.IsNullOrWhiteSpace(config.EnrollUrl))
            return "No setup address is configured. Check enrollUrl in appsettings.json.";

        // Redirects are not followed, for the same reason as the heartbeat: a
        // host-changing redirect drops headers and produces failures that look
        // like something else entirely.
        using var http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
        {
            Timeout = TimeSpan.FromSeconds(20),
        };

        try
        {
            var payload = JsonSerializer.Serialize(new
            {
                code,
                pcNumber,
                machineName = Environment.MachineName,
            });

            using var response = await http.PostAsync(
                config.EnrollUrl,
                new StringContent(payload, Encoding.UTF8, "application/json"));

            var body = await response.Content.ReadAsStringAsync();

            if ((int)response.StatusCode is >= 300 and < 400)
            {
                var target = response.Headers.Location?.ToString() ?? "(not given)";
                return $"The setup address redirects to {target}. Use that address in appsettings.json.";
            }

            if (!response.IsSuccessStatusCode)
                return ExtractError(body) ?? $"Setup failed (HTTP {(int)response.StatusCode}).";

            if (!AgentConfig.SaveEnrollment(body, out var saveError))
                return saveError ?? "Could not save the settings.";

            AgentLog.Info($"Enrollment succeeded{(pcNumber is int n ? $" as PC {n}" : "")}. Settings saved.");
            return null;
        }
        catch (Exception ex)
        {
            AgentLog.Error($"Enrollment failed: {ex}");
            return $"Could not reach the website. Check this PC's internet connection.\n{ex.Message}";
        }
    }

    /// <summary>
    /// A first guess at this PC's number from its Windows name: "PC5",
    /// "PC-05" and "GAMING-PC-12" give 5, 5 and 12. Null when there is none.
    /// </summary>
    public static int? GuessPcNumber(string machineName)
    {
        var match = TrailingNumber().Match(machineName);
        return match.Success && int.TryParse(match.Groups[1].Value, out var n) && n is >= 1 and <= 99 ? n : null;
    }

    /// <summary>The PC number as typed, or null when it is not 1 to 99.</summary>
    public static int? ParsePcNumber(string text)
    {
        var digits = Regex.Replace(text, "[^0-9]", "");
        return int.TryParse(digits, out var n) && n is >= 1 and <= 99 ? n : null;
    }

    /// <summary>Pulls the server's own message out, which is friendlier than a status code.</summary>
    private static string? ExtractError(string body)
    {
        try
        {
            using var document = JsonDocument.Parse(body);
            if (document.RootElement.TryGetProperty("error", out var error))
                return error.GetString();
        }
        catch
        {
            // Not JSON; fall back to the caller's generic message.
        }

        return null;
    }

    [GeneratedRegex(@"(\d{1,2})\D*$")]
    private static partial Regex TrailingNumber();
}
