namespace PcLockAgent;

/// <summary>
/// Asks staff for the 5-digit exit code, on a number pad.
/// </summary>
/// <remarks>
/// Replaces a free-text password box. The code is digits only, typed on the
/// keyboard's number keys or on the buttons here, and it checks itself the
/// moment the fifth digit goes in - there is nothing to press afterwards.
/// <para>
/// Five digits is a hundred thousand codes, which a patient customer could
/// work through if every try were free. They are not: see
/// <see cref="ExitCodeLockout"/>.
/// </para>
/// <para>
/// Owned by whichever screen is in front, so Windows keeps it above that
/// screen without anything being taken out of always-on-top - which is what
/// briefly showed the taskbar with the old box.
/// </para>
/// </remarks>
internal sealed class ExitCodeForm : Form
{
    public const int CodeLength = 5;

    private readonly string? _storedHash;
    private readonly Label _message;
    private readonly Panel _dots;
    private readonly List<Button> _keys = [];
    private readonly System.Windows.Forms.Timer _lockoutTimer;

    private string _entered = string.Empty;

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
        Size = new Size(380, 560);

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

        _dots = new Panel
        {
            Bounds = new Rectangle(40, 100, Width - 80, 44),
            BackColor = Color.Transparent,
        };
        _dots.Paint += (_, e) => PaintDots(e.Graphics);

        _message = new Label
        {
            Text = string.Empty,
            Font = Arena.Sans(10f, FontStyle.Bold),
            ForeColor = Palette.Accent,
            AutoSize = false,
            TextAlign = ContentAlignment.MiddleCenter,
            Bounds = new Rectangle(10, 150, Width - 20, 22),
        };

        Controls.Add(title);
        Controls.Add(hint);
        Controls.Add(_dots);
        Controls.Add(_message);

        BuildKeypad(top: 184);

        var cancel = new Button
        {
            Text = "CANCEL",
            Font = Arena.Display(11f, FontStyle.Bold),
            ForeColor = Palette.TextMuted,
            BackColor = Palette.Surface,
            FlatStyle = FlatStyle.Flat,
            Bounds = new Rectangle(40, Height - 66, Width - 80, 44),
            Cursor = Cursors.Hand,
            DialogResult = DialogResult.Cancel,
            FlatAppearance = { BorderSize = 1, BorderColor = Color.FromArgb(46, 242, 240, 234) },
        };
        Controls.Add(cancel);
        CancelButton = cancel;

        KeyDown += OnKeyDown;

        _lockoutTimer = new System.Windows.Forms.Timer { Interval = 500 };
        _lockoutTimer.Tick += (_, _) => RefreshLockout();

        Shown += (_, _) =>
        {
            RefreshLockout();
            _lockoutTimer.Start();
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

    // -----------------------------------------------------------------------
    // Keypad
    // -----------------------------------------------------------------------

    private void BuildKeypad(int top)
    {
        // 1 2 3 / 4 5 6 / 7 8 9 / clear 0 back - the phone layout, which is
        // what people reach for on a screen, rather than the calculator one.
        string[] labels = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "CLEAR", "0", "BACK"];

        const int columns = 3;
        const int gap = 10;
        var keyWidth = (Width - 80 - gap * (columns - 1)) / columns;
        const int keyHeight = 62;

        for (var i = 0; i < labels.Length; i++)
        {
            var label = labels[i];
            var row = i / columns;
            var column = i % columns;

            var isDigit = label.Length == 1 && char.IsDigit(label[0]);

            var key = new Button
            {
                Text = label,
                Font = isDigit ? Arena.Mono(20f) : Arena.Display(11f, FontStyle.Bold),
                ForeColor = isDigit ? Palette.TextPrimary : Palette.TextMuted,
                BackColor = Palette.Background,
                FlatStyle = FlatStyle.Flat,
                Bounds = new Rectangle(
                    40 + column * (keyWidth + gap),
                    top + row * (keyHeight + gap),
                    keyWidth,
                    keyHeight),
                Cursor = Cursors.Hand,
                TabStop = false,
                FlatAppearance =
                {
                    BorderSize = 1,
                    BorderColor = Color.FromArgb(36, 242, 240, 234),
                    MouseOverBackColor = Palette.SurfaceHover,
                },
            };

            key.Click += (_, _) =>
            {
                if (isDigit)
                {
                    AddDigit(label[0]);
                }
                else if (label == "CLEAR")
                {
                    ClearEntry();
                }
                else
                {
                    RemoveDigit();
                }
            };

            _keys.Add(key);
            Controls.Add(key);
        }
    }

    private void OnKeyDown(object? sender, KeyEventArgs e)
    {
        var digit = e.KeyCode switch
        {
            >= Keys.D0 and <= Keys.D9 when !e.Shift => (char)('0' + (e.KeyCode - Keys.D0)),
            >= Keys.NumPad0 and <= Keys.NumPad9 => (char)('0' + (e.KeyCode - Keys.NumPad0)),
            _ => '\0',
        };

        if (digit != '\0')
        {
            AddDigit(digit);
            e.Handled = e.SuppressKeyPress = true;
            return;
        }

        if (e.KeyCode == Keys.Back)
        {
            RemoveDigit();
            e.Handled = e.SuppressKeyPress = true;
        }
        else if (e.KeyCode == Keys.Delete)
        {
            ClearEntry();
            e.Handled = e.SuppressKeyPress = true;
        }
    }

    // -----------------------------------------------------------------------
    // Entry
    // -----------------------------------------------------------------------

    private void AddDigit(char digit)
    {
        if (ExitCodeLockout.IsLockedOut(out _) || _entered.Length >= CodeLength)
        {
            return;
        }

        _entered += digit;
        _message.Text = string.Empty;
        _dots.Invalidate();

        if (_entered.Length == CodeLength)
        {
            // After this paint, so the fifth dot is seen to fill before the
            // check - which takes a moment, on purpose - runs.
            BeginInvoke(new Action(CheckCode));
        }
    }

    private void RemoveDigit()
    {
        if (_entered.Length == 0)
        {
            return;
        }

        _entered = _entered[..^1];
        _dots.Invalidate();
    }

    private void ClearEntry()
    {
        _entered = string.Empty;
        _dots.Invalidate();
    }

    private void CheckCode()
    {
        if (_entered.Length != CodeLength)
        {
            return;
        }

        UseWaitCursor = true;
        var correct = ExitPassword.Verify(_entered, _storedHash);
        UseWaitCursor = false;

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

        _entered = string.Empty;
        _dots.Invalidate();

        if (!RefreshLockout())
        {
            _message.Text = "Wrong code. Try again.";
        }
    }

    /// <summary>
    /// Disables the keypad while guessing is paused, and says for how long.
    /// </summary>
    /// <returns>Whether a pause is in force.</returns>
    private bool RefreshLockout()
    {
        var locked = ExitCodeLockout.IsLockedOut(out var remaining);

        foreach (var key in _keys)
        {
            key.Enabled = !locked;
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

    private void PaintDots(Graphics g)
    {
        g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;

        const int size = 22;
        const int gap = 22;
        var total = CodeLength * size + (CodeLength - 1) * gap;
        var left = (_dots.Width - total) / 2;
        var top = (_dots.Height - size) / 2;

        using var filled = new SolidBrush(Palette.Accent);
        using var empty = new Pen(Color.FromArgb(110, 242, 240, 234), 2f);

        for (var i = 0; i < CodeLength; i++)
        {
            var rect = new Rectangle(left + i * (size + gap), top, size, size);
            if (i < _entered.Length)
            {
                g.FillEllipse(filled, rect);
            }
            else
            {
                g.DrawEllipse(empty, rect);
            }
        }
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
