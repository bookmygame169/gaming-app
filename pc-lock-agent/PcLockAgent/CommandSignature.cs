using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace PcLockAgent;

/// <summary>
/// Checks that a command really came from the BookMyGame website.
/// </summary>
/// <remarks>
/// The broker password on this PC sits in a file the customer's account can
/// read, because this agent runs as that account and has to read it too. Before
/// this check, anyone who copied that password could publish an unlock to this
/// station from their phone and play for free.
/// <para>
/// The website now signs every command with a private key that exists only on
/// the website. This file holds the matching public key, which can only check
/// signatures, never make them - so it is safe in a public repository and safe
/// on a café PC. A command without a valid signature is dropped, whoever sent
/// it and whatever password they used.
/// </para>
/// <para>
/// The signed text is rebuilt here from the parsed values, in the same order as
/// <c>canonicalCommandText</c> in <c>src/lib/stationCommandSigning.ts</c>.
/// Change one and you must change the other, or every command is refused.
/// </para>
/// </remarks>
internal static class CommandSignature
{
    private const string Version = "v1";

    /// <summary>
    /// The public half of the website's STATION_COMMAND_SIGNING_KEY.
    /// </summary>
    /// <remarks>
    /// Compiled in rather than read from a settings file: a file in the install
    /// folder is one more thing to keep away from customers, and a key they
    /// could swap for their own would undo the whole check. Replacing the key
    /// means generating a new pair, putting the private half on Vercel and
    /// shipping a new build with this value changed.
    /// </remarks>
    private const string PublicKeyPem =
        "-----BEGIN PUBLIC KEY-----\n" +
        "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE1uqy4hVSy/gqCTWHnktHiVgmcQnl\n" +
        "T+w+Dc5i+8sk22pY/5jDRxsZICbXYi7DR6AiLIUDp1lRkl63vd2r9ObueA==\n" +
        "-----END PUBLIC KEY-----\n";

    private static readonly Lazy<ECDsa> PublicKey = new(() =>
    {
        var key = ECDsa.Create();
        key.ImportFromPem(PublicKeyPem);
        return key;
    });

    /// <summary>
    /// Whether <paramref name="command"/> was signed by the website for this station.
    /// </summary>
    /// <param name="problem">Why it was refused, for the log.</param>
    public static bool IsGenuine(
        StationCommand command,
        string stationId,
        string? ownCafeId,
        out string problem)
    {
        if (string.IsNullOrWhiteSpace(command.Signature))
        {
            problem = "it is not signed";
            return false;
        }

        // Both are signed, and both are what makes a captured command useless
        // later - so a command without them is refused rather than waved
        // through on the strength of a signature over blanks.
        if (string.IsNullOrWhiteSpace(command.CommandId) || command.IssuedAt is null)
        {
            problem = "it has no command_id or issued_at";
            return false;
        }

        // The legacy topic has no café in it, so two cafés with a pc-01 both
        // hear each other's commands there. The café is signed, so this cannot
        // be faked - it only has to be compared.
        if (!string.IsNullOrWhiteSpace(ownCafeId)
            && !string.Equals(command.CafeId, ownCafeId, StringComparison.Ordinal))
        {
            problem = $"it is for café '{command.CafeId ?? "(none)"}', not this one";
            return false;
        }

        byte[] signature;
        try
        {
            signature = Convert.FromBase64String(command.Signature);
        }
        catch (FormatException)
        {
            problem = "the signature is not valid base64";
            return false;
        }

        var text = CanonicalText(stationId, command);

        bool valid;
        try
        {
            // Default signature format for ECDsa is IEEE P1363 (r||s, 64 bytes
            // for P-256), which is what the website produces.
            valid = PublicKey.Value.VerifyData(
                Encoding.UTF8.GetBytes(text),
                signature,
                HashAlgorithmName.SHA256);
        }
        catch (CryptographicException ex)
        {
            problem = $"the signature could not be checked ({ex.Message})";
            return false;
        }

        if (!valid)
        {
            problem = "the signature does not match (not sent by the website, edited, or meant for another station)";
            return false;
        }

        problem = string.Empty;
        return true;
    }

    /// <summary>The exact text the website signed.</summary>
    internal static string CanonicalText(string stationId, StationCommand command) => string.Join(
        "|",
        Version,
        stationId.Trim().ToLowerInvariant(),
        command.CafeId ?? string.Empty,
        (command.Action ?? string.Empty).Trim().ToLowerInvariant(),
        Number(command.DurationSeconds),
        command.SessionId ?? string.Empty,
        command.OpenEnded == true ? "1" : "0",
        Number(command.RemainingSeconds),
        command.CommandId ?? string.Empty,
        Number(command.IssuedAt));

    private static string Number(long? value) =>
        value is { } number ? number.ToString(CultureInfo.InvariantCulture) : string.Empty;
}
