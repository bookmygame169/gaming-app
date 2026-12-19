using System.Drawing.Drawing2D;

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
    internal enum Action { Restart, ShutDown }

    private readonly bool _restart;
    private readonly Color _accent;
    private readonly Font _heading = new("Segoe UI Black", 30, FontStyle.Italic, GraphicsUnit.Pixel);
    private readonly Font _copy = new("Segoe UI", 16, FontStyle.Regular, GraphicsUnit.Pixel);
    private readonly Font _button = new("Segoe UI", 16, FontStyle.Bold, GraphicsUnit.Pixel);
    private readonly Font _brand = new("Segoe UI", 12, FontStyle.Bold, GraphicsUnit.Pixel);

    private ConfirmForm(string station, Action action)
    {
        _restart = action == Action.Restart;
        _accent = _restart ? Palette.Accent : Color.FromArgb(255, 134, 103);
        var verb = _restart ? "Restart" : "Shut down";
        Text = $"{verb} PC?";
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterParent;
        ShowInTaskbar = false;
        TopMost = true;
        BackColor = Color.FromArgb(19, 22, 33);
        DoubleBuffered = true;
        ClientSize = new Size(460, 368);
        Round(this, 24);

        var stationTag = Caption($"///   BOOKMYGAME   /   {station.ToUpperInvariant()}", _brand, Palette.Accent, 17, 26);
        stationTag.BackColor = Color.Transparent;
        stationTag.AutoEllipsis = true;
        Caption(Text.ToUpperInvariant(), _heading, Color.White, 155, 48);
        Caption(_restart
            ? "This PC will restart and return to the lock screen."
            : "This PC will turn off. Press the power button to turn it back on.",
            _copy, Color.FromArgb(199, 204, 221), 205, 62);

        var cancel = Choice("Cancel", DialogResult.Cancel, 28, Color.FromArgb(40, 46, 61), Color.White);
        Choice(verb, DialogResult.OK, 236, _accent, Palette.Ink);
        // A repeated Enter from the lock screen must not confirm a power action.
        CancelButton = cancel;
        Shown += (_, _) => cancel.Focus();
    }

    private Label Caption(string text, Font font, Color color, int top, int height)
    {
        var label = new Label
        {
            Text = text, Font = font, ForeColor = color, UseMnemonic = false,
            Bounds = new Rectangle(28, top, ClientSize.Width - 56, height),
            TextAlign = ContentAlignment.MiddleCenter,
        };
        Controls.Add(label);
        return label;
    }

    private Button Choice(string text, DialogResult result, int left, Color background, Color ink)
    {
        var button = new Button
        {
            Text = text, DialogResult = result, Font = _button, Cursor = Cursors.Hand,
            BackColor = background, ForeColor = ink, FlatStyle = FlatStyle.Flat,
            FlatAppearance = { BorderSize = 0, MouseOverBackColor = ControlPaint.Light(background, .15f) },
            Bounds = new Rectangle(left, 288, 196, 52),
        };
        Round(button, 13);
        Controls.Add(button);
        return button;
    }

    private static void Round(Control control, int radius)
    {
        using var path = new GraphicsPath();
        int d = radius * 2;
        path.AddArc(0, 0, d, d, 180, 90);
        path.AddArc(control.Width - d, 0, d, d, 270, 90);
        path.AddArc(control.Width - d, control.Height - d, d, d, 0, 90);
        path.AddArc(0, control.Height - d, d, d, 90, 90);
        path.CloseFigure();
        control.Region = new Region(path);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        var banner = new Rectangle(0, 0, ClientSize.Width, 155);
        using var wash = new LinearGradientBrush(banner, Color.FromArgb(36, 37, 53), BackColor, 90f);
        g.FillRectangle(wash, banner);
        using var stripe = new Pen(Color.FromArgb(5, Color.White), 10);
        for (int x = 0; x < ClientSize.Width + 80; x += 27)
            g.DrawLine(stripe, x, 0, x - 72, 150);

        int x0 = ClientSize.Width / 2;
        using var glow = new SolidBrush(Color.FromArgb(30, _accent));
        using var face = new SolidBrush(BackColor);
        using var ring = new Pen(Color.FromArgb(140, _accent));
        g.FillEllipse(glow, x0 - 44, 55, 88, 88);
        g.FillEllipse(face, x0 - 36, 63, 72, 72);
        g.DrawEllipse(ring, x0 - 36, 63, 72, 72);
        using var ink = new Pen(_accent, 3.5f) { StartCap = LineCap.Round, EndCap = LineCap.Round };
        if (_restart)
        {
            g.DrawArc(ink, x0 - 14, 85, 28, 28, 176, 305);
            g.DrawLines(ink, new[] { new Point(x0 - 15, 90), new Point(x0 - 15, 99), new Point(x0 - 6, 99) });
        }
        else
        {
            g.DrawArc(ink, x0 - 14, 85, 28, 28, -52, 284);
            g.DrawLine(ink, x0, 82, x0, 98);
        }
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (!disposing) return;
        _heading.Dispose();
        _copy.Dispose();
        _button.Dispose();
        _brand.Dispose();
    }

    public static bool Ask(IWin32Window owner, string station, Action action)
    {
        using var form = new ConfirmForm(station, action);
        return form.ShowDialog(owner) == DialogResult.OK;
    }
}
