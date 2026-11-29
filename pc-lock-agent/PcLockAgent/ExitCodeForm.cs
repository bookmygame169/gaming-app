namespace PcLockAgent;

/// <summary>
/// Asks staff for the 5-digit exit code, in one box.
/// </summary>
/// <remarks>
/// A single text box that takes digits only, shows dots rather than the digits
/// so nobody standing behind can read the code, and checks itself the moment
/// the fifth digit goes in - there is nothing to press afterwards.
/// <para>
/// The first version drew a phone-style keypad under the box. The café asked
/// for just the box: staff type on the keyboard, and the buttons were only in
/// the way.
/// </para>
/// <para>
/// Five digits is a hundred thousand codes, which a patient customer could
/// work through if every try were free. They are not: see
/// <see cref="ExitCodeLockout"/>.
/// </para>
/// <para>
/// Owned by whichever screen is in front, so Windows keeps it above that
/// screen without anything being taken out of always-on-top - which is what
/// briefly showed the taskbar with the old password box.
/// </para>
/// </remarks>
internal sealed class ExitCodeForm : Form
{
    public const int CodeLength = 5;

    private readonly string? _storedHash;
    private readonly TextBox _code;
    private readonly Label _message;
    private readonly System.Windows.Forms.Timer _lockoutTimer;

    private bool _checking;

    public bool Accepted { get; private set; }

    public ExitCodeForm(string? storedHash)
    {
        _storedHash = storedHash;

        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterParent;
        ShowInTaskbar = false;
        TopMost = true;
        KeyPreview = true;
        DoubleBuffered = true;
        BackColor = Palette.Surface;
        Size = new Size(380, 290);

        var title = new Label
        {
            Text = "Staff exit",
            Font = Arena.Display(20f, FontStyle.Bold),
            ForeColor = Palette.TextPrimary,
            AutoSize = false,
            TextAlign = ContentAlignment.MiddleCenter,
            Bounds = new Rectangle(0, 26, Width, 36),
        };

        var hint = new Label
        {
            Text = "Enter the 5-digit code",
            Font = Arena.Sans(11f),
            ForeColor = Palette.TextMuted,
            AutoSize = false,
            TextAlign = ContentAlignment.MiddleCenter,
            Bounds = new Rectangle(0, 62, Width, 24),
        };

        _code = new TextBox
        {
            Font = Arena.Mono(26f),
            ForeColor = Palette.TextPrimary,
            BackColor = Palette.Background,
            BorderStyle = BorderStyle.FixedSingle,
            TextAlign = HorizontalAlignment.Center,
            MaxLength = CodeLength,
            UseSystemPasswordChar = true,
            ShortcutsEnabled = false,
            Bounds = new Rectangle(80, 100, Width - 160, 50),
        };
        _code.KeyPress += OnCodeKeyPress;
        _code.TextChanged += (_, _) => OnCodeChanged();

        _message = new Label
        {
            Text = string.Empty,
            Font = Arena.Sans(10f, FontStyle.Bold),
            ForeColor = Palette.Accent,
            AutoSize = false,
            TextAlign = ContentAlignment.MiddleCenter,
            Bounds = new Rectangle(10, 160, Width - 20, 22),
        };

        var cancel = new Button
        {
            Text = "CANCEL",
            Font = Arena.Display(11f, FontStyle.Bold),
            ForeColor = Palette.TextMuted,
            BackColor = Palette.Surface,
            FlatStyle = FlatStyle.Flat,
            Bounds = new Rectangle(40, Height - 74, Width - 80, 44),
            Cursor = Cursors.Hand,
            TabStop = false,
            DialogResult = DialogResult.Cancel,
            FlatAppearance = { BorderSize = 1, BorderColor = Color.FromArgb(46, 242, 240, 234) },
        };

        Controls.Add(title);
        Controls.Add(hint);
        Controls.Add(_code);
        Controls.Add(_message);
        Controls.Add(cancel);
        CancelButton = cancel;

        _lockoutTimer = new System.Windows.Forms.Timer { Interval = 500 };
        _lockoutTimer.Tick += (_, _) => RefreshLockout();

        Shown += (_, _) =>
        {
            RefreshLockout();
            _lockoutTimer.Start();
            _code.Focus();
        };
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);

        using var edge = new Pen(Color.FromArgb(70, Palette.Accent), 1);
        e.Graphics.DrawRectangle(edge, 0, 0, Width - 1, Height - 1);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _lockoutTimer.Stop();
            _lockoutTimer.Dispose();
        }

        base.Dispose(disposing);
    }

    /// <summary>Digits and Backspace get in; everything else is dropped.</summary>
    private void OnCodeKeyPress(object? sender, KeyPressEventArgs e)
    {
        if (!char.IsDigit(e.KeyChar) && e.KeyChar != (char)Keys.Back)
        {
            e.Handled = true;
        }
    }

    private void OnCodeChanged()
    {
        // KeyPress cannot stop everything (an input method, a paste that got
        // past ShortcutsEnabled), so the text itself is cleaned as well.
        var digits = new string(_code.Text.Where(char.IsDigit).Take(CodeLength).ToArray());
        if (digits != _code.Text)
        {
            _code.Text = digits;
            _code.SelectionStart = digits.Length;
            return;
        }

        if (digits.Length > 0 && !_message.Text.StartsWith("Too many", StringComparison.Ordinal))
        {
            _message.Text = string.Empty;
        }

        if (digits.Length == CodeLength && !_checking)
        {
            // After this paint, so the fifth dot is seen to land before the
            // check - which takes a moment, on purpose - runs.
            BeginInvoke(new Action(CheckCode));
        }
    }

    private void CheckCode()
    {
        if (_code.Text.Length != CodeLength || IsDisposed)
        {
            return;
        }

        _checking = true;
        UseWaitCursor = true;
        var correct = ExitPassword.Verify(_code.Text, _storedHash);
        UseWaitCursor = false;
        _checking = false;

        if (correct)
        {
            ExitCodeLockout.RecordSuccess();
            AgentLog.Info("Staff exit code accepted.");
            Accepted = true;
            DialogResult = DialogResult.OK;
            Close();
            return;
        }

        ExitCodeLockout.RecordFailure();
        AgentLog.Warn("Wrong staff exit code entered.");

        _code.Clear();

        if (!RefreshLockout())
        {
            _message.Text = "Wrong code. Try again.";
            _code.Focus();
        }
    }

    /// <summary>
    /// Disables the box while guessing is paused, and says for how long.
    /// </summary>
    /// <returns>Whether a pause is in force.</returns>
    private bool RefreshLockout()
    {
        var locked = ExitCodeLockout.IsLockedOut(out var remaining);

        if (_code.Enabled == locked)
        {
            _code.Enabled = !locked;
            if (!locked)
            {
                _code.Focus();
            }
        }

        if (locked)
        {
            var seconds = (int)Math.Ceiling(remaining.TotalSeconds);
            _message.Text = seconds >= 60
                ? $"Too many wrong codes. Try again in {seconds / 60}:{seconds % 60:00}."
                : $"Too many wrong codes. Try again in {seconds}s.";
        }
        else if (_message.Text.StartsWith("Too many", StringComparison.Ordinal))
        {
            _message.Text = string.Empty;
        }

        return locked;
    }
}

/// <summary>
/// Makes guessing the exit code slow.
/// </summary>
/// <remarks>
/// Five wrong codes and the keypad stops for a minute; every further five
/// doubles the pause, up to half an hour. Someone who mistypes twice loses
/// nothing; someone working through all hundred thousand codes would need
/// months at the keyboard. Kept for as long as the agent runs, which on a
/// customer account is until the PC restarts.
/// </remarks>
internal static class ExitCodeLockout
{
    private const int FreeTries = 5;
    private static readonly TimeSpan FirstPause = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan LongestPause = TimeSpan.FromMinutes(30);

    private static int _failures;
    private static DateTime _lockedUntilUtc = DateTime.MinValue;

    public static bool IsLockedOut(out TimeSpan remaining)
    {
        remaining = _lockedUntilUtc - DateTime.UtcNow;
        return remaining > TimeSpan.Zero;
    }

    public static void RecordFailure()
    {
        _failures++;

        if (_failures % FreeTries != 0)
        {
            return;
        }

        var rounds = _failures / FreeTries;
        var pause = TimeSpan.FromTicks(Math.Min(
            FirstPause.Ticks * (1L << Math.Min(rounds - 1, 10)),
            LongestPause.Ticks));

        _lockedUntilUtc = DateTime.UtcNow + pause;
        AgentLog.Warn($"{_failures} wrong exit codes. Keypad paused for {pause.TotalMinutes:0} min.");
    }

    public static void RecordSuccess()
    {
        _failures = 0;
        _lockedUntilUtc = DateTime.MinValue;
    }
}
