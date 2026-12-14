using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;

namespace PcLockAgent;

/// <summary>
/// Waking a PC that is switched off, and telling the dashboard how to wake this one.
/// </summary>
/// <remarks>
/// A switched-off PC can still hear one thing: a "magic packet" on its own
/// network, six bytes of FF followed by its network card's address sixteen
/// times. The website cannot send one - the packet does not cross the
/// internet into a café's network - so it asks a PC that is on to send it.
/// <para>
/// The PC being woken must have Wake-on-LAN turned on in its BIOS and on its
/// network card, and be wired: Wi-Fi cards do not listen while off.
/// </para>
/// </remarks>
internal static class WakeOnLan
{
    /// <summary>The address of this PC's wired network card, or null if it has none that is up.</summary>
    public static string? WiredMacAddress()
    {
        try
        {
            var card = NetworkInterface.GetAllNetworkInterfaces()
                .Where(nic => nic.OperationalStatus == OperationalStatus.Up
                              && nic.NetworkInterfaceType is NetworkInterfaceType.Ethernet
                                  or NetworkInterfaceType.GigabitEthernet
                                  or NetworkInterfaceType.FastEthernetT
                                  or NetworkInterfaceType.FastEthernetFx
                              && !IsVirtual(nic))
                .OrderByDescending(nic => nic.GetIPProperties().GatewayAddresses.Count > 0)
                .FirstOrDefault();

            var bytes = card?.GetPhysicalAddress().GetAddressBytes();
            return bytes is { Length: 6 } ? string.Join(":", bytes.Select(b => b.ToString("X2"))) : null;
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read the network card's address: {ex.Message}");
            return null;
        }
    }

    /// <summary>Virtual switches and VPNs are not what the BIOS wakes on.</summary>
    private static bool IsVirtual(NetworkInterface nic)
    {
        var text = $"{nic.Name} {nic.Description}".ToLowerInvariant();
        return new[] { "virtual", "hyper-v", "vmware", "virtualbox", "vpn", "tap-", "loopback", "bluetooth", "zerotier", "tailscale" }
            .Any(text.Contains);
    }

    /// <summary>Sends the magic packet for this address on every local network this PC is on.</summary>
    public static bool Send(string mac)
    {
        var hex = new string(mac.Where(Uri.IsHexDigit).ToArray());
        if (hex.Length != 12)
        {
            AgentLog.Warn($"Not waking '{mac}': that is not a network card address.");
            return false;
        }

        var target = Enumerable.Range(0, 6).Select(i => Convert.ToByte(hex.Substring(i * 2, 2), 16)).ToArray();
        var packet = new byte[6 + 16 * 6];
        for (var i = 0; i < 6; i++) packet[i] = 0xFF;
        for (var i = 0; i < 16; i++) Buffer.BlockCopy(target, 0, packet, 6 + i * 6, 6);

        // The plain broadcast, and each network's own broadcast address:
        // some routers drop 255.255.255.255 but pass 192.168.1.255.
        var addresses = new HashSet<IPAddress> { IPAddress.Broadcast };
        try
        {
            foreach (var nic in NetworkInterface.GetAllNetworkInterfaces().Where(n => n.OperationalStatus == OperationalStatus.Up))
            {
                foreach (var unicast in nic.GetIPProperties().UnicastAddresses)
                {
                    if (unicast.Address.AddressFamily != AddressFamily.InterNetwork || IPAddress.IsLoopback(unicast.Address))
                    {
                        continue;
                    }

                    var ip = unicast.Address.GetAddressBytes();
                    var mask = unicast.IPv4Mask.GetAddressBytes();
                    var broadcast = new byte[4];
                    for (var i = 0; i < 4; i++) broadcast[i] = (byte)(ip[i] | ~mask[i]);
                    addresses.Add(new IPAddress(broadcast));
                }
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not list this PC's networks: {ex.Message}");
        }

        var sent = 0;
        using var udp = new UdpClient { EnableBroadcast = true };
        foreach (var address in addresses)
        {
            foreach (var port in new[] { 9, 7 })
            {
                try
                {
                    udp.Send(packet, packet.Length, new IPEndPoint(address, port));
                    sent++;
                }
                catch (Exception ex)
                {
                    AgentLog.Warn($"Wake packet to {address}:{port} failed: {ex.Message}");
                }
            }
        }

        AgentLog.Info($"Sent the wake signal for {mac} ({sent} packets).");
        return sent > 0;
    }
}
