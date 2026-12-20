namespace PcLockAgent;

/// <summary>
/// The process each of the games most cafés run actually runs as.
/// </summary>
/// <remarks>
/// A desktop shortcut says how to start a game, never what to watch for once
/// it is running: Valorant's shortcut starts the Riot Client, Counter-Strike's
/// starts Steam, and the game itself is a different process that appears a
/// minute later. The café's list on the website can say, but only when its
/// name matches the shortcut's exactly ("CS2" against "Counter-Strike 2" does
/// not). This fills the gap for the well-known titles, so the agent can tell a
/// game that is running from a launcher that is still thinking about it.
/// </remarks>
internal static class KnownGames
{
    /// <summary>
    /// Name (letters and digits only, lower case) → process name without .exe.
    /// Longer names first, so "Grand Theft Auto V Enhanced" is not taken for
    /// the original.
    /// </summary>
    private static readonly (string Name, string Process)[] Processes =
    {
        ("grandtheftautovenhanced", "GTA5_Enhanced"),
        ("gta5enhanced", "GTA5_Enhanced"),
        ("gtavenhanced", "GTA5_Enhanced"),
        ("grandtheftautov", "GTA5"),
        ("gtav", "GTA5"),
        ("gta5", "GTA5"),
        ("valorant", "VALORANT-Win64-Shipping"),
        ("counterstrike2", "cs2"),
        ("cs2", "cs2"),
        ("counterstrikeglobaloffensive", "csgo"),
        ("fortnite", "FortniteClient-Win64-Shipping"),
        ("rocketleague", "RocketLeague"),
        ("apexlegends", "r5apex"),
        ("pubg", "TslGame"),
        ("playerunknownsbattlegrounds", "TslGame"),
        ("dota2", "dota2"),
        ("leagueoflegends", "League of Legends"),
        ("easportsfc26", "FC26"),
        ("easportsfc25", "FC25"),
        ("easportsfc24", "FC24"),
        ("fc26", "FC26"),
        ("fc25", "FC25"),
        ("fc24", "FC24"),
        ("overwatch", "Overwatch"),
        ("roblox", "RobloxPlayerBeta"),
        ("marvelrivals", "Marvel-Win64-Shipping"),
        ("tekken8", "Polaris-Win64-Shipping"),
        ("forzahorizon5", "ForzaHorizon5"),
        ("tomclancysrainbowsixsiege", "RainbowSix"),
        ("rainbowsixsiege", "RainbowSix"),
        ("genshinimpact", "GenshinImpact"),
        ("callofduty", "cod"),
        ("warzone", "cod"),
        ("eldenring", "eldenring"),
        ("cyberpunk2077", "Cyberpunk2077"),
        ("reddeadredemption2", "RDR2"),
        ("thefinals", "Discovery"),
        ("efootball", "eFootball"),
        ("fallguys", "FallGuys_client_game"),
        ("amongus", "Among Us"),
    };

    /// <summary>The process this game runs as, if it is one of the known ones.</summary>
    public static string? ProcessFor(string name)
    {
        var key = new string(name.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant();
        if (key.Length < 3)
        {
            return null;
        }

        foreach (var (known, process) in Processes)
        {
            if (key == known || key.StartsWith(known, StringComparison.Ordinal))
            {
                return process;
            }
        }

        return null;
    }
}
