using System.Text.Json.Serialization;

namespace PcLockAgent;

/// <summary>
/// A command from the backend on <c>cafe/station/{station_id}/command</c>.
/// </summary>
/// <remarks>
/// Wire format, as defined in the project plan:
/// <code>
/// {"action": "unlock", "duration_seconds": 3600, "session_id": "..."}
/// {"action": "lock"}
/// {"action": "warn", "remaining_seconds": 300}
/// {"action": "restart"}
/// </code>
/// Every field is nullable because this arrives off the network from another
/// codebase — a missing or misspelled field must be a rejected command, not a
/// crash on a kiosk no one is watching.
/// </remarks>
internal sealed record StationCommand
{
    [JsonPropertyName("action")]
    public string? Action { get; init; }

    [JsonPropertyName("duration_seconds")]
    public int? DurationSeconds { get; init; }

    [JsonPropertyName("session_id")]
    public string? SessionId { get; init; }

    /// <summary>
    /// An unlimited membership, where the duration is only a backstop.
    /// </summary>
    /// <remarks>
    /// The seconds on the command still arrive and are still counted, because
    /// a member who walks out without ending their session must not leave a PC
    /// unlocked all night. But they are not time the customer is spending, so
    /// the screen shows no clock and gives no warnings - a countdown on a plan
    /// sold as unlimited is the machine calling the café a liar.
    /// </remarks>
    [JsonPropertyName("open_ended")]
    public bool? OpenEnded { get; init; }

    [JsonPropertyName("remaining_seconds")]
    public int? RemainingSeconds { get; init; }

    /// <summary>
    /// Unique per published command, so the same one is never acted on twice.
    /// </summary>
    /// <remarks>
    /// Optional, because an older backend does not send it and refusing every
    /// command from one would take the whole café offline on deploy order
    /// alone.
    /// </remarks>
    [JsonPropertyName("command_id")]
    public string? CommandId { get; init; }

    /// <summary>
    /// Unix seconds when the backend published this.
    /// </summary>
    /// <remarks>
    /// An unlock is worth money, so one captured off the broker should not be
    /// worth anything an hour later. Also optional, for the same reason as
    /// <see cref="CommandId"/>.
    /// </remarks>
    [JsonPropertyName("issued_at")]
    public long? IssuedAt { get; init; }

    /// <summary>The café this command is for. Signed, and checked against our own.</summary>
    [JsonPropertyName("cafe_id")]
    public string? CafeId { get; init; }

    /// <summary>
    /// The website's signature over this command, base64.
    /// </summary>
    /// <remarks>
    /// Required. See <see cref="CommandSignature"/> for what it covers and why
    /// a command without one is ignored.
    /// </remarks>
    [JsonPropertyName("sig")]
    public string? Signature { get; init; }
}

/// <summary>
/// Status published back to <c>cafe/station/{station_id}/status</c>, used by the
/// backend both as a heartbeat and to confirm a lock/unlock actually happened.
/// </summary>
internal sealed record StationStatus
{
    [JsonPropertyName("station_id")]
    public required string StationId { get; init; }

    [JsonPropertyName("status")]
    public required string Status { get; init; }

    [JsonPropertyName("session_id")]
    public string? SessionId { get; init; }

    [JsonPropertyName("timestamp")]
    public required string Timestamp { get; init; }
}
