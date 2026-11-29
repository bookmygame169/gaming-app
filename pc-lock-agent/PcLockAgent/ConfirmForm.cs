namespace PcLockAgent;

/// <summary>
/// A yes/no question asked over the lock screen, in the lock screen's own look.
/// </summary>
/// <remarks>
/// Replaces the Windows message box for Restart and Shut down. That box could
/// only be seen by first taking the lock screen out of always-on-top, which
/// made the screen flicker and, for as long as the question was up, let the
/// Windows taskbar show over the top of it - a Start button a customer could
/// click on a machine that is meant to be locked.
/// <para>
/// This one is owned by the lock screen. Windows keeps an owned window above
/// its owner, and a topmost owner makes it topmost too, so nothing underneath
/// ever has to be lowered.
/// </para>
/// </remarks>
internal sealed class ConfirmForm : Form
{
    private ConfirmForm(string headline, string detail, string confirmText)
    {
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterParent;
        ShowInTaskbar = false;
        TopMost = true;
        KeyPreview = true;
        BackColor = Palette.Surface;
        DoubleBuffered = true;
        Size = new Size(520, 260);
        Padding = new Padding(36, 32, 36, 28);

        var title = new Label
        {
            Text = headline,
            Font = Arena.Display(20f, FontStyle.Bold),
            ForeColor = Palette.TextPrimary,
            AutoSize = false,
            Dock = DockStyle.Top,
            Height = 44,
        };

        var body = new Label
        {
            Text = detail,
            Font = Arena.Sans(11.5f),
            ForeColor = Palette.TextMuted,
            AutoSize = false,
            Dock = DockStyle.Top,
            Height = 64,
        };

        var cancel = new Button
        {
            Text = "CANCEL",
            DialogResult = DialogResult.Cancel,
            Font = Arena.Display(12f, FontStyle.Bold),
            ForeColor = Palette.TextPrimary,
            BackColor = Palette.Background,
            FlatStyle = FlatStyle.Flat,
            Size = new Size(170, 56),
            Cursor = Cursors.Hand,
            FlatAppearance = { BorderSize = 1, BorderColor = Color.FromArgb(60, 242, 240, 234) },
        };

        var confirm = new Button
        {
            Text = confirmText.ToUpperInvariant(),
            DialogResult = DialogResult.OK,
            Font = Arena.Display(12f, FontStyle.Bold),
            ForeColor = Palette.Ink,
            BackColor = Palette.Accent,
            FlatStyle = FlatStyle.Flat,
            Size = new Size(200, 56),
            Cursor = Cursors.Hand,
            FlatAppearance = { BorderSize = 0 },
        };

        // Big, and side by side at the bottom: these get pressed with a mouse
        // somebody has just picked up, and sometimes with a finger.
        var buttons = new FlowLayoutPanel
        {
            Dock = DockStyle.Bottom,
            Height = 60,
            FlowDirection = FlowDirection.RightToLeft,
            WrapContents = false,
            BackColor = Color.Transparent,
            Margin = Padding.Empty,
        };
        confirm.Margin = new Padding(12, 0, 0, 0);
        cancel.Margin = Padding.Empty;
        buttons.Controls.Add(confirm);
        buttons.Controls.Add(cancel);

        Controls.Add(buttons);
        Controls.Add(body);
        Controls.Add(title);

        AcceptButton = confirm;
        CancelButton = cancel;

        // The person pressed Restart on purpose; Enter finishing that is what
        // they expect. Esc and Cancel are both there for a slip.
        Shown += (_, _) => confirm.Focus();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);

        // A thin accent edge so the card reads as part of the lock screen, not
        // a window that wandered in from somewhere else.
        using var edge = new Pen(Color.FromArgb(70, Palette.Accent), 1);
        e.Graphics.DrawRectangle(edge, 0, 0, Width - 1, Height - 1);
    }

    /// <summary>Asks, and says whether the answer was yes.</summary>
    public static bool Ask(IWin32Window owner, string headline, string detail, string confirmText)
    {
        using var form = new ConfirmForm(headline, detail, confirmText);
        return form.ShowDialog(owner) == DialogResult.OK;
    }
}
