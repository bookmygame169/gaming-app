import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_CAFE_PC_GAMES, mapGameRowToAgentJson } from "@/lib/cafePcGames";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { siteOrigin } from "@/lib/siteOrigin";
import { ownStationToken } from "@/lib/stationAgentAuth";
import { stationBrokerSettings } from "@/lib/stationBroker";
import { ANY_PC, pcStationName } from "@/lib/stationEnrollment";

export const dynamic = "force-dynamic";

type EnrollmentRow = {
  id: string;
  cafe_id: string;
  station_name: string;
  expires_at: string;
  redeemed_at: string | null;
};

/**
 * POST /api/stations/enroll
 *
 * Exchanges a single-use pairing code for this station's settings.
 *
 * Body: { code, pcNumber?, machineName? }
 *
 * A café-wide code works for any PC of the café until it expires, and the PC
 * says which number it is: pcNumber 5 makes it pc-05. A code for one station
 * is used up by the first PC that redeems it.
 *
 * Unauthenticated by design — the caller is a PC that has just been installed
 * and holds no credentials yet. The code IS the credential: single-use, expiring
 * in two hours, and only creatable by a signed-in owner.
 *
 * This is what keeps the installer free of secrets. Without it the broker
 * password would have to be baked into every download, which cannot then be
 * hosted publicly or shared between cafés.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const code = String(body?.code || "").trim().toUpperCase();
    const machineName = body?.machineName ? String(body.machineName).slice(0, 200) : null;
    const pcNumber = Number(body?.pcNumber);
    const pcStation = pcStationName(body?.pcNumber);

    if (!code) {
      return NextResponse.json({ error: "A setup code is required" }, { status: 400 });
    }

    // The PCs get a broker login of their own, never the website's. Whatever
    // is handed out here ends up in a file the customer's account can read,
    // and the website's login is the one that publishes unlocks.
    //
    // Checked before the code is looked at, so a missing setting does not use
    // up somebody's code on the way to an error.
    const brokerCheck = stationBrokerSettings();
    if (!brokerCheck.ok) {
      console.error(`Refusing to enroll: ${brokerCheck.problem}`);
      return NextResponse.json(
        { error: "This site is not set up for stations yet. Contact support." },
        { status: 503 }
      );
    }
    const broker = brokerCheck.settings;

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("station_enrollments")
      .select("id, cafe_id, station_name, expires_at, redeemed_at")
      .eq("code", code)
      .maybeSingle();

    if (error) {
      console.error("Enrollment lookup failed:", error.message);
      return NextResponse.json({ error: "Could not check that code" }, { status: 500 });
    }

    const enrollment = data as EnrollmentRow | null;

    // One message for every rejection, so a caller guessing codes learns nothing
    // about which ones exist.
    const rejection = NextResponse.json(
      { error: "That setup code is not valid. Generate a new one from your dashboard." },
      { status: 404 }
    );

    if (!enrollment) return rejection;
    if (enrollment.redeemed_at) return rejection;
    if (new Date(enrollment.expires_at).getTime() < Date.now()) return rejection;

    const cafeWide = enrollment.station_name === ANY_PC;
    let stationName = enrollment.station_name;

    if (cafeWide) {
      if (!pcStation) {
        return NextResponse.json({ error: "Type this PC's number, from 1 to 99." }, { status: 400 });
      }
      stationName = pcStation;

      // Two machines on one number would take turns knocking each other off
      // the broker and both answer that station's unlocks.
      const { data: live } = await supabase
        .from("station_status")
        .select("last_seen_at")
        .eq("cafe_id", enrollment.cafe_id)
        .eq("station_name", stationName)
        .maybeSingle();
      const seenAgo = live?.last_seen_at ? Date.now() - new Date(live.last_seen_at).getTime() : Infinity;
      if (seenAgo < 90_000) {
        return NextResponse.json(
          { error: `PC ${pcNumber} is already running on another computer. Use a different number, or switch that one off first.` },
          { status: 409 }
        );
      }

      // The dashboard lists pc-01 up to the café's PC count, so a sixth PC
      // raises it to six and shows up in Stations straight away.
      const { data: cafeRow } = await supabase.from("cafes").select("pc_count").eq("id", enrollment.cafe_id).maybeSingle();
      if (cafeRow && (Number(cafeRow.pc_count) || 0) < pcNumber) {
        await supabase.from("cafes").update({ pc_count: pcNumber }).eq("id", enrollment.cafe_id);
      }
    }

    // A station's own code is marked used before the settings are returned,
    // and only if still unredeemed, so two machines racing on the same code
    // cannot both be handed credentials. A café-wide code is meant for every
    // PC in the room and stays usable until it expires or is replaced.
    if (!cafeWide) {
      const { data: claimed, error: claimError } = await supabase
        .from("station_enrollments")
        .update({
          redeemed_at: new Date().toISOString(),
          redeemed_machine: machineName,
        })
        .eq("id", enrollment.id)
        .is("redeemed_at", null)
        .select("id")
        .maybeSingle();

      if (claimError) {
        console.error("Failed to claim enrollment code:", claimError.message);
        return NextResponse.json({ error: "Could not use that code" }, { status: 500 });
      }

      if (!claimed) {
        // Another machine claimed it between the read and the update.
        return rejection;
      }
    } else {
      console.info(`Café-wide setup code used: ${stationName} on ${machineName ?? "an unnamed PC"}.`);
    }

    // The site's public address, not the one this request seems to have come
    // to: behind a host's proxy that is an internal address, and the PC keeps
    // whatever it is given here.
    const origin = siteOrigin(request.url);

    const { data: gameRows } = await supabase
      .from("cafe_pc_games")
      .select("name, exe_path, arguments, process_name, icon_path, working_directory, sort_order")
      .eq("cafe_id", enrollment.cafe_id)
      .eq("active", true)
      .order("sort_order", { ascending: true });

    const games =
      gameRows && gameRows.length > 0
        ? gameRows.map((row) =>
            mapGameRowToAgentJson({
              name: String(row.name),
              exe_path: String(row.exe_path),
              arguments: row.arguments ? String(row.arguments) : null,
              process_name: row.process_name ? String(row.process_name) : null,
              icon_path: row.icon_path ? String(row.icon_path) : null,
              working_directory: row.working_directory ? String(row.working_directory) : null,
              sort_order: Number(row.sort_order) || 0,
            })
          )
        : DEFAULT_CAFE_PC_GAMES.map(mapGameRowToAgentJson);

    // The cafe's own name, so the lock screen can carry the cafe's branding
    // rather than the platform's. Without this a station only ever learns a
    // cafe id, which is why "PLAYTIME" was hardcoded into the agent - and why
    // every other cafe's PCs would have said PlayTime too.
    const { data: cafe } = await supabase
      .from("cafes")
      .select("name")
      .eq("id", enrollment.cafe_id)
      .maybeSingle();

    // This station's own token, good for this station and nothing else. Never
    // the master token: that one would open every café's routes.
    const heartbeatToken = ownStationToken(enrollment.cafe_id, stationName);

    return NextResponse.json({
      stationId: stationName,
      cafeName: cafe?.name ?? null,
      mqtt: {
        host: broker.host,
        port: broker.port,
        useTls: broker.useTls,
        username: broker.username,
        password: broker.password,
      },
      heartbeat: heartbeatToken
        ? {
            url: `${origin}/api/stations/heartbeat`,
            token: heartbeatToken,
            cafeId: enrollment.cafe_id,
          }
        : null,
      games,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to enroll";
    console.error("Station enrollment error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
