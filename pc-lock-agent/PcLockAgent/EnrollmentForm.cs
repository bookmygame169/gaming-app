namespace PcLockAgent;

/// <summary>
/// Shown the first time the agent runs on a machine that has not been linked to
/// a café yet. Takes the setup code from the dashboard and fetches this
/// station's settings.
/// </summary>
/// <remarks>
/// This is what lets the installer be a plain public download. Without it, the
/// broker password would have to be baked into every copy — which means it
/// cannot be hosted openly, cannot be shared between cafés, and has to be
/// rebuilt and reinstalled everywhere whenever the password changes.
/// </remarks>
internal sealed class EnrollmentForm : Form
{
    private readonly AgentConfig _config;

    private TextBox _pcBox = null!;
    private TextBox _codeBox = null!;
    private Button _connectButton = null!;
    private Label _statusLabel = null!;

    public EnrollmentForm(AgentConfig config)
    {
        _config = config;
        BuildLayout();
    }

    private void BuildLayout()
    {
        Text = "BookMyGame — Set up this PC";
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(520, 410);
        BackColor = Palette.Background;

        var heading = new Label
        {
            Text = "Set up this PC",
            Font = new Font("Segoe UI", 20f, FontStyle.Bold),
            ForeColor = Palette.TextPrimary,
            AutoSize = true,
            Location = new Point(32, 28),
        };

        var explanation = new Label
        {
            Text =
                "Type this PC's number, and the setup code from the Stations tab\n" +
                "of your BookMyGame owner dashboard. One code works on every PC.",
            Font = new Font("Segoe UI", 10f),
            ForeColor = Palette.TextMuted,
            AutoSize = true,
            Location = new Point(34, 70),
        };

        var pcLabel = new Label
        {
            Text = "PC number",
            Font = new Font("Segoe UI", 9f, FontStyle.Bold),
            ForeColor = Palette.TextMuted,
            AutoSize = true,
            Location = new Point(34, 128),
        };

        _pcBox = new TextBox
        {
            Font = new Font("Consolas", 18f, FontStyle.Bold),
            TextAlign = HorizontalAlignment.Center,
            BackColor = Palette.Surface,
            ForeColor = Palette.TextPrimary,
            BorderStyle = BorderStyle.FixedSingle,
            Location = new Point(34, 150),
            Width = 120,
            MaxLength = 2,
            // A guess from the Windows name, "PC5" → 5, to check rather than type.
            Text = Enrollment.GuessPcNumber(Environment.MachineName)?.ToString() ?? string.Empty,
        };

        var codeLabel = new Label
        {
            Text = "Setup code",
            Font = new Font("Segoe UI", 9f, FontStyle.Bold),
            ForeColor = Palette.TextMuted,
            AutoSize = true,
            Location = new Point(34, 208),
        };

        _codeBox = new TextBox
        {
            Font = new Font("Consolas", 18f, FontStyle.Bold),
            CharacterCasing = CharacterCasing.Upper,
            TextAlign = HorizontalAlignment.Center,
            BackColor = Palette.Surface,
            ForeColor = Palette.TextPrimary,
            BorderStyle = BorderStyle.FixedSingle,
            Location = new Point(34, 230),
            Width = 452,
            MaxLength = 20,
        };

        _connectButton = new Button
        {
            Text = "Connect this PC",
            Font = new Font("Segoe UI", 11f, FontStyle.Bold),
            BackColor = Palette.Accent,
            ForeColor = Palette.Ink,
            FlatStyle = FlatStyle.Flat,
            Location = new Point(34, 288),
            Size = new Size(452, 44),
        };
        _connectButton.FlatAppearance.BorderSize = 0;
        _connectButton.Click += async (_, _) => await EnrollAsync();

        _statusLabel = new Label
        {
            Text = string.Empty,
            Font = new Font("Segoe UI", 9f),
            ForeColor = Palette.TextMuted,
            AutoSize = false,
            Location = new Point(34, 342),
            Size = new Size(452, 50),
        };

        Controls.AddRange([heading, explanation, pcLabel, _pcBox, codeLabel, _codeBox, _connectButton, _statusLabel]);

        AcceptButton = _connectButton;
    }

    private async Task EnrollAsync()
    {
        var pcNumber = Enrollment.ParsePcNumber(_pcBox.Text);
        if (pcNumber is null)
        {
            SetStatus("Type this PC's number, from 1 to 99 (PC 5 is 5).", isError: true);
            return;
        }

        _connectButton.Enabled = false;
        SetStatus("Connecting…", isError: false);

        try
        {
            var error = await Enrollment.RunAsync(_config, _codeBox.Text, pcNumber);
            if (error is not null)
            {
                SetStatus(error, isError: true);
                return;
            }

            DialogResult = DialogResult.OK;
            Close();
        }
        finally
        {
            _connectButton.Enabled = true;
        }
    }

    private void SetStatus(string message, bool isError)
    {
        _statusLabel.Text = message;
        _statusLabel.ForeColor = isError ? Palette.Accent : Palette.TextMuted;
    }
}
