import { NextRequest, NextResponse } from "next/server";
import {
  getOwnedBookingIdForBookingItem,
  getOwnedCafeIdForBooking,
  requireOwnerCafeAccess,
  requireOwnerContext,
} from "@/lib/ownerAuth";
import {
  encodeAssignedStationsTitle,
  findConflictingStations,
  getOccupiedUnitCountForConsole,
  getItemDurationFromPayload,
  loadStationReservationState,
  parseAssignedStationsFromTitle,
  reserveStations,
} from "@/lib/ownerStationAssignments";
import { getInitialOwnerBookingStatus } from "@/lib/bookingFilters";
import { syncStationsForBooking } from "@/lib/stationSync";
import { sendStationCommands } from "@/lib/stationCommands";
import { awardPointsForBooking } from "@/lib/loyalty";
import { insertBooking } from "@/lib/bookingInstants";

export const dynamic = 'force-dynamic';

// Accepts: 10-digit Indian numbers (9876543210), with optional +91/0 prefix, or international E.164
const PHONE_REGEX = /^(\+91|0)?[6-9]\d{9}$|^\+\d{7,15}$/;

function validatePhone(phone: unknown): boolean {
  if (!phone || phone === null) return true; // phone is optional
  if (typeof phone !== "string") return false;
  return PHONE_REGEX.test(phone.trim());
}

function toDbInteger(value: unknown, fallback = 0): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.round(numeric));
}

function toPositiveDbInteger(value: unknown, fallback = 1): number {
  return Math.max(1, toDbInteger(value, fallback));
}

function isMissingBookingsUpdatedAtError(error: { message?: string | null } | null | undefined): boolean {
  const message = error?.message?.toLowerCase() || "";
  return message.includes("bookings.updated_at") && message.includes("does not exist");
}

function getItemDuration(item: { duration?: number; title?: string | null }): number | null {
  if (typeof item.duration === "number" && item.duration > 0) {
    return item.duration;
  }

  const parsedTitleDuration = parseInt(item.title || "", 10);
  return Number.isNaN(parsedTitleDuration) || parsedTitleDuration <= 0
    ? null
    : parsedTitleDuration;
}

function deriveBookingDuration(
  items: Array<{ duration?: number; title?: string | null }> | undefined,
  fallback?: number
): number {
  const maxItemDuration = (items || []).reduce((max, item) => {
    const duration = getItemDuration(item);
    return duration ? Math.max(max, duration) : max;
  }, 0);

  if (maxItemDuration > 0) return maxItemDuration;
  if (typeof fallback === "number" && fallback > 0) return fallback;
  return 60;
}

function normalizeBookingItemTitle(item: { duration?: number; title?: string | null }): string {
  if (item.title?.trim()) {
    return item.title.trim();
  }

  const duration = getItemDuration(item);
  return String(duration || 60);
}

type BookingItemPayload = {
  id?: string;
  console: string;
  quantity: number;
  price: number;
  title?: string | null;
  duration?: number;
  /** A game priced above its console, e.g. "GTA 6". Null for a normal session. */
  game_title?: string | null;
};

type BookingItemRecord = {
  id: string;
  console?: string | null;
  quantity?: number | null;
  price?: number | null;
  title?: string | null;
};

function normaliseConsoleForStations(raw: string | null | undefined): string {
  const normalized = (raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");

  return normalized === "steering_wheel" ? "steering" : normalized;
}

function normalizeBookingItemPayload(raw: Partial<BookingItemPayload>, fallback?: BookingItemRecord): BookingItemPayload {
  return {
    id: raw.id ?? fallback?.id,
    console: String(raw.console ?? fallback?.console ?? ""),
    quantity: toPositiveDbInteger(raw.quantity ?? fallback?.quantity ?? 1, 1),
    price: toDbInteger(raw.price ?? fallback?.price ?? 0, 0),
    title: raw.title ?? fallback?.title ?? null,
    duration: raw.duration == null ? undefined : toPositiveDbInteger(raw.duration, 60),
    game_title:
      typeof raw.game_title === "string" && raw.game_title.trim()
        ? raw.game_title.trim().slice(0, 60)
        : null,
  };
}

function getRequestedStationsForItem(item: BookingItemPayload): string[] {
  const consoleType = normaliseConsoleForStations(item.console);
  const requestedStations = parseAssignedStationsFromTitle(item.title).filter((stationName) =>
    stationName.startsWith(`${consoleType}-`)
  );
  const requiredUnits = getOccupiedUnitCountForConsole(consoleType, item.quantity);

  return requestedStations.length === requiredUnits ? requestedStations : [];
}

// PUT /api/owner/billing — update booking + optional booking_item or items array
export async function PUT(request: NextRequest) {
  try {
    const auth = await requireOwnerContext(request);
    if (auth.response) {
      return auth.response;
    }

    const { ownerId, supabase } = auth.context;
    const { bookingId, bookingItemId, booking, item, items, updatedAtCheck, checkout } = await request.json();

    if (!bookingId) {
      return NextResponse.json({ error: "bookingId is required" }, { status: 400 });
    }

    if (booking?.customer_phone && !validatePhone(booking.customer_phone)) {
      return NextResponse.json({ error: "Invalid phone number format" }, { status: 400 });
    }

    // 'wallet' only for a booking the customer already paid online from their
    // wallet: checking it out keeps how it was paid.
    if (checkout && (booking?.status !== 'completed' || !['cash', 'upi', 'wallet'].includes(booking?.payment_mode) || bookingItemId || items)) {
      return NextResponse.json({ error: "Checkout requires completion and a payment method for the whole booking" }, { status: 400 });
    }

    const ownedCafeId = await getOwnedCafeIdForBooking(supabase, bookingId, ownerId);
    if (!ownedCafeId) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    const { data: existingBooking, error: existingBookingError } = await supabase
      .from("bookings")
      .select("id, cafe_id, deleted_at, booking_date, start_time, duration, status")
      .eq("id", bookingId)
      .maybeSingle();

    if (existingBookingError) {
      return NextResponse.json({ error: existingBookingError.message }, { status: 500 });
    }

    if (!existingBooking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (existingBooking?.deleted_at) {
      return NextResponse.json({ error: "Deleted bookings cannot be edited" }, { status: 409 });
    }

    const ALLOWED_BOOKING_FIELDS = ['status', 'total_amount', 'payment_mode', 'customer_name', 'customer_phone', 'booking_date', 'duration', 'start_time'] as const;
    const safeBooking: Record<string, unknown> = {};
    if (booking) {
      for (const key of ALLOWED_BOOKING_FIELDS) {
        if (booking[key] !== undefined) safeBooking[key] = booking[key];
      }
    }
    if (safeBooking.total_amount !== undefined) {
      safeBooking.total_amount = toDbInteger(safeBooking.total_amount, 0);
    }
    if (safeBooking.duration !== undefined) {
      safeBooking.duration = toPositiveDbInteger(safeBooking.duration, Number(existingBooking.duration || 60));
    }

    // Checking out is the moment the whole bill is settled: record it as paid
    // in full, so the booking's paid amount always matches what it cost.
    if (checkout) {
      const [{ data: itemRows }, { data: orderRows }] = await Promise.all([
        supabase.from("booking_items").select("price").eq("booking_id", bookingId),
        supabase.from("booking_orders").select("total_price").eq("booking_id", bookingId),
      ]);
      const settled =
        (itemRows ?? []).reduce((sum, row) => sum + (Number(row.price) || 0), 0) +
        (orderRows ?? []).reduce((sum, row) => sum + (Number(row.total_price) || 0), 0);
      safeBooking.paid_amount = toDbInteger(settled, 0);
      safeBooking.paid_at = new Date().toISOString();
    }

    // Conflict detection: if caller provided a base updated_at, verify it hasn't changed
    if (updatedAtCheck) {
      const { data: currentVersionRow, error: versionError } = await supabase
        .from("bookings")
        .select("updated_at")
        .eq("id", bookingId)
        .maybeSingle();

      if (versionError && !isMissingBookingsUpdatedAtError(versionError)) {
        console.error("Error fetching booking version:", versionError);
      }

      const currentVersion = currentVersionRow?.updated_at ?? null;
      if (currentVersion && currentVersion !== updatedAtCheck) {
        return NextResponse.json({ error: 'Conflict: booking was modified after you opened it' }, { status: 409 });
      }
    }

    let resolvedItemsForWrite: BookingItemPayload[] | null = null;
    let shouldDeleteMissingItems = false;
    let stationConflictCheck: {
      bookingDate: string;
      startTime: string;
      duration: number;
      stationNames: string[];
      revertItems: BookingItemRecord[];
    } | null = null;

    if ((bookingItemId && item) || (items && Array.isArray(items))) {
      const { data: currentDbItems, error: getError } = await supabase
        .from("booking_items")
        .select("id, console, quantity, price, title")
        .eq("booking_id", bookingId);

      if (getError) {
        return NextResponse.json({ error: getError.message }, { status: 500 });
      }

      const currentItems = (currentDbItems || []) as BookingItemRecord[];
      const currentById = new Map(currentItems.map((currentItem) => [currentItem.id, currentItem]));
      let proposedItems: BookingItemPayload[];

      if (items && Array.isArray(items)) {
        shouldDeleteMissingItems = true;
        proposedItems = items.map((rawItem: Partial<BookingItemPayload>) =>
          normalizeBookingItemPayload(rawItem, rawItem.id ? currentById.get(rawItem.id) : undefined)
        );
      } else {
        const targetItem = currentById.get(bookingItemId);
        if (!targetItem) {
          return NextResponse.json({ error: "Booking item not found" }, { status: 404 });
        }

        proposedItems = currentItems.map((currentItem) =>
          currentItem.id === bookingItemId
            ? normalizeBookingItemPayload({ ...item, id: bookingItemId }, currentItem)
            : normalizeBookingItemPayload({}, currentItem)
        );
      }

      if (proposedItems.some((proposedItem) => !proposedItem.console)) {
        return NextResponse.json({ error: "Each booking item must include a console" }, { status: 400 });
      }

      const nextBookingDate = String(safeBooking.booking_date ?? existingBooking.booking_date ?? "");
      const nextStartTime = String(safeBooking.start_time ?? existingBooking.start_time ?? "");
      const requestedDuration = deriveBookingDuration(proposedItems, Number(safeBooking.duration ?? existingBooking.duration ?? 60));

      try {
        const reservationState = await loadStationReservationState(
          supabase,
          ownedCafeId,
          nextBookingDate,
          nextStartTime,
          requestedDuration,
          bookingId
        );

        resolvedItemsForWrite = proposedItems.map((proposedItem) => {
          const duration = getItemDurationFromPayload(proposedItem);
          const assignedStations = reserveStations(
            reservationState,
            proposedItem.console,
            proposedItem.quantity,
            getRequestedStationsForItem(proposedItem)
          );

          return {
            ...proposedItem,
            title: encodeAssignedStationsTitle(duration, assignedStations),
          };
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to assign stations";
        return NextResponse.json({ error: message }, { status: 409 });
      }

      const assignedStationNames = resolvedItemsForWrite.flatMap((it) => parseAssignedStationsFromTitle(it.title));
      if (assignedStationNames.length > 0) {
        stationConflictCheck = {
          bookingDate: nextBookingDate,
          startTime: nextStartTime,
          duration: requestedDuration,
          stationNames: assignedStationNames,
          revertItems: currentItems,
        };
      }

      safeBooking.duration = toPositiveDbInteger(requestedDuration, Number(existingBooking.duration || 60));
    }

    // Support item sync — upsert FIRST, delete AFTER to avoid data loss on failure
    if (resolvedItemsForWrite) {
      const itemIdsToKeep = resolvedItemsForWrite.filter(it => it.id).map(it => it.id);
      const { data: currentDbItems, error: getError } = await supabase
        .from("booking_items")
        .select("id")
        .eq("booking_id", bookingId);

      if (getError) {
        return NextResponse.json({ error: getError.message }, { status: 500 });
      }

      const dbItemIds = (currentDbItems || []).map(it => it.id);
      const itemIdsToDelete = dbItemIds.filter(id => !itemIdsToKeep.includes(id));

      // 2. Upsert (update existing + insert new) BEFORE deleting — if this fails, nothing is lost
      const itemResults = await Promise.all(resolvedItemsForWrite.map((it: BookingItemPayload) => {
        if (it.id) {
          return supabase
            .from("booking_items")
            .update({ console: it.console, quantity: it.quantity, price: toDbInteger(it.price, 0), title: it.title })
            .eq("id", it.id)
            .eq("booking_id", bookingId);
        } else {
          return supabase
            .from("booking_items")
            .insert({ booking_id: bookingId, console: it.console, quantity: it.quantity, price: toDbInteger(it.price, 0), title: it.title });
        }
      }));
      const firstItemError = itemResults.find(r => r.error);
      if (firstItemError?.error) {
        // Upserts failed — no deletes happened, DB is still intact
        return NextResponse.json({ error: firstItemError.error.message }, { status: 500 });
      }

      // 3. Only delete removed items AFTER successful upserts
      if (shouldDeleteMissingItems && itemIdsToDelete.length > 0) {
        const { error: delError } = await supabase
          .from("booking_items")
          .delete()
          .in("id", itemIdsToDelete)
          .eq("booking_id", bookingId);
        if (delError) return NextResponse.json({ error: delError.message }, { status: 500 });
      }

      // Re-verify no concurrent request claimed the same station(s) between
      // our read and this write. If it did, revert the items we just wrote
      // back to their pre-edit state and ask the caller to retry — better
      // than silently leaving two bookings on the same physical station.
      if (stationConflictCheck) {
        const conflicts = await findConflictingStations(
          supabase,
          ownedCafeId,
          stationConflictCheck.bookingDate,
          stationConflictCheck.startTime,
          stationConflictCheck.duration,
          bookingId,
          stationConflictCheck.stationNames
        );
        if (conflicts.length > 0) {
          await Promise.all(stationConflictCheck.revertItems.map((revertItem) =>
            supabase
              .from("booking_items")
              .update({
                console: revertItem.console,
                quantity: revertItem.quantity,
                price: revertItem.price,
                title: revertItem.title,
              })
              .eq("id", revertItem.id)
              .eq("booking_id", bookingId)
          ));
          return NextResponse.json(
            { error: `${conflicts.map((s) => s.toUpperCase()).join(", ")} was just booked by someone else. Please try again.` },
            { status: 409 }
          );
        }
      }
    }

    // Update booking
    if (booking || Object.keys(safeBooking).length > 0) {
      if (Object.keys(safeBooking).length === 0 && !resolvedItemsForWrite) {
        return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
      }
      const update = supabase
        .from("bookings")
        .update(safeBooking)
        .eq("id", bookingId);
      const { data: updated, error: bookingError } = checkout
        ? await update.eq("status", "in-progress").is("deleted_at", null).select("id").maybeSingle()
        : await update;

      if (bookingError) {
        console.error("Error updating booking fields:", { bookingId, ownerId }, bookingError.message);
        return NextResponse.json({ error: bookingError.message }, { status: 500 });
      }
      if (checkout && !updated) {
        return NextResponse.json({ error: "This booking is no longer active. Refresh before checking it out." }, { status: 409 });
      }
    }

    // Push the change out to the machine. Adding time here would otherwise
    // leave the PC still locking at the original hour, and marking a booking
    // cancelled would leave it running.
    await syncStationsForBooking(supabase, bookingId);

    // Points are earned when a session finishes, not when it is booked, so a
    // cancelled or abandoned booking never pays out. Awarding is idempotent, so
    // a second edit after completion cannot pay twice.
    if (String(safeBooking.status ?? "").toLowerCase() === "completed") {
      const { data: completed } = await supabase
        .from("bookings")
        .select("id, cafe_id, customer_phone, user_id, booking_date")
        .eq("id", bookingId)
        .maybeSingle();

      if (completed) {
        await awardPointsForBooking(supabase, completed);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("Error updating booking:", err);
    const message = err instanceof Error ? err.message : "Failed to update booking";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/owner/billing — delete booking or specific booking_item
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireOwnerContext(request);
    if (auth.response) {
      return auth.response;
    }

    const { ownerId, supabase } = auth.context;
    const { bookingId, specificItemId, deleted_remark } = await request.json();

    if (!bookingId) {
      return NextResponse.json({ error: "bookingId is required" }, { status: 400 });
    }

    const ownedCafeId = await getOwnedCafeIdForBooking(supabase, bookingId, ownerId);
    if (!ownedCafeId) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    const { data: existingBooking, error: existingBookingError } = await supabase
      .from("bookings")
      .select("deleted_at")
      .eq("id", bookingId)
      .maybeSingle();

    if (existingBookingError) {
      return NextResponse.json({ error: existingBookingError.message }, { status: 500 });
    }

    if (existingBooking?.deleted_at) {
      return NextResponse.json({ error: "Booking is already deleted" }, { status: 409 });
    }

    if (specificItemId) {
      const ownedBookingId = await getOwnedBookingIdForBookingItem(
        supabase,
        specificItemId,
        ownerId
      );

      if (!ownedBookingId || ownedBookingId !== bookingId) {
        return NextResponse.json(
          { error: "Booking item not found" },
          { status: 404 }
        );
      }

      // Read which machines this item held before it disappears. Once the row
      // is gone there is nothing left to say which station to switch off, and
      // it would sit unlocked with no booking behind it.
      const { data: itemBeingRemoved } = await supabase
        .from("booking_items")
        .select("title")
        .eq("id", specificItemId)
        .maybeSingle();

      const freedStations = parseAssignedStationsFromTitle(itemBeingRemoved?.title);

      // Hard-delete individual booking_item (items are not soft-deleted)
      const { error: itemError } = await supabase
        .from("booking_items")
        .delete()
        .eq("id", specificItemId);

      if (itemError) {
        return NextResponse.json({ error: itemError.message }, { status: 500 });
      }

      // Recompute total_amount server-side from the remaining items rather
      // than trusting a client-supplied figure — a stale or tampered
      // newTotalAmount must never silently overwrite the real total.
      const { data: remainingItems, error: remainingItemsError } = await supabase
        .from("booking_items")
        .select("price")
        .eq("booking_id", bookingId);

      if (remainingItemsError) {
        return NextResponse.json({ error: remainingItemsError.message }, { status: 500 });
      }

      const recomputedTotal = (remainingItems || []).reduce(
        (sum, item) => sum + (Number(item.price) || 0),
        0
      );

      const { error: updateError } = await supabase
        .from("bookings")
        .update({ total_amount: toDbInteger(recomputedTotal, 0) })
        .eq("id", bookingId);

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }

      // Only the machine that was removed. The rest of the booking is still
      // running and is brought back in line below.
      if (freedStations.length > 0) {
        try {
          await sendStationCommands(freedStations, () => ({ action: "lock" }), {
            cafeId: ownedCafeId,
          });
        } catch (err) {
          console.error("Could not lock the removed station:", err);
        }
      }
    } else {
      // Soft-delete the full booking by setting deleted_at + remark
      const { error } = await supabase
        .from("bookings")
        .update({
          deleted_at: new Date().toISOString(),
          deleted_remark: deleted_remark || null,
        })
        .eq("id", bookingId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    // Removing one console leaves the rest of the booking running, so the
    // remaining machines are re-synced rather than switched off. Deleting the
    // whole booking locks everything: there is no paid time behind it any more,
    // and a machine running against a record that no longer exists is the case
    // the audit log was added to catch.
    await syncStationsForBooking(supabase, bookingId, { forceLock: !specificItemId });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("Error deleting booking:", err);
    const message = err instanceof Error ? err.message : "Failed to delete booking";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/owner/billing — create booking + booking_items
export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) {
    return auth.response;
  }

  const { ownerId, supabase } = auth.context;
  const body = await request.json();
  const { booking, items } = body;

  if (!booking?.cafe_id) {
    return NextResponse.json({ error: "booking.cafe_id is required" }, { status: 400 });
  }

  if (booking.customer_phone && !validatePhone(booking.customer_phone)) {
    return NextResponse.json({ error: "Invalid phone number format" }, { status: 400 });
  }

  const accessResponse = await requireOwnerCafeAccess(
    supabase,
    ownerId,
    booking.cafe_id
  );
  if (accessResponse) {
    return accessResponse;
  }

  let resolvedItems: BookingItemPayload[] = Array.isArray(items)
    ? items.map((item: Partial<BookingItemPayload>) => normalizeBookingItemPayload(item))
    : [];
  const requestedDuration = deriveBookingDuration(resolvedItems, booking.duration);

  if (resolvedItems.length > 0) {
    try {
      const reservationState = await loadStationReservationState(
        supabase,
        booking.cafe_id,
        booking.booking_date,
        booking.start_time,
        requestedDuration
      );

      resolvedItems = resolvedItems.map((item) => {
        const duration = getItemDurationFromPayload(item);
        const requestedStations = parseAssignedStationsFromTitle(item.title);
        const assignedStations = reserveStations(
          reservationState,
          item.console,
          item.quantity,
          requestedStations
        );

        return {
          ...item,
          title: encodeAssignedStationsTitle(duration, assignedStations),
        };
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to assign stations";
      return NextResponse.json({ error: message }, { status: 409 });
    }
  }

  const resolvedDuration = requestedDuration;

  // Paid before playing: the amount taken now, timed by the server. Never for
  // an advance booking, which is paid online and confirmed separately.
  const { paid_at: _ignoredPaidAt, paid_amount: rawPaidAmount, ...bookingFields } = booking;
  void _ignoredPaidAt;
  const paidAmount = booking.source !== "advance" && rawPaidAmount != null
    ? toDbInteger(rawPaidAmount, 0)
    : null;

  const resolvedBooking = {
    ...bookingFields,
    ...(paidAmount !== null ? { paid_amount: paidAmount, paid_at: new Date().toISOString() } : {}),
    total_amount: toDbInteger(booking.total_amount, 0),
    duration: toPositiveDbInteger(resolvedDuration, 60),
    status: booking.status === "in-progress" || booking.status === "confirmed"
      ? getInitialOwnerBookingStatus(booking.booking_date, booking.start_time)
      : booking.status,
  };

  const { data: newBooking, error: bookingError } = await insertBooking(
    supabase,
    resolvedBooking as Record<string, unknown>,
    "*"
  );

  if (bookingError || !newBooking) return NextResponse.json({ error: bookingError?.message || "Could not create the booking." }, { status: 500 });

  if (resolvedItems.length > 0) {
    const itemsToInsert = resolvedItems.map((item: BookingItemPayload) => ({
      booking_id: newBooking.id,
      console: item.console,
      quantity: item.quantity,
      price: toDbInteger(item.price, 0),
      title: normalizeBookingItemTitle(item),
      // Only sent when set, so a database without the column (migration
      // 20261129150000 not yet run) still takes every normal booking.
      ...(item.game_title ? { game_title: item.game_title } : {}),
    }));

    const { error: itemsError } = await supabase
      .from('booking_items')
      .insert(itemsToInsert);

    if (itemsError) {
      await supabase.from('bookings').delete().eq('id', newBooking.id);
      return NextResponse.json({ error: itemsError.message }, { status: 500 });
    }

    // Re-verify no concurrent request claimed the same station(s) between our
    // read and this write. If it did, undo this booking and ask the caller
    // to retry rather than silently leaving two bookings on one station.
    const assignedStationNames = resolvedItems.flatMap((item) => parseAssignedStationsFromTitle(item.title));
    if (assignedStationNames.length > 0) {
      const conflicts = await findConflictingStations(
        supabase,
        booking.cafe_id,
        booking.booking_date,
        booking.start_time,
        resolvedDuration,
        newBooking.id,
        assignedStationNames
      );
      if (conflicts.length > 0) {
        await supabase.from('booking_items').delete().eq('booking_id', newBooking.id);
        await supabase.from('bookings').delete().eq('id', newBooking.id);
        return NextResponse.json(
          { error: `${conflicts.map((s) => s.toUpperCase()).join(", ")} was just booked by someone else. Please try again.` },
          { status: 409 }
        );
      }
    }
  }

  // A walk-in is created with the customer standing at the machine, so unlock it
  // rather than making staff go and find the booking they just made. This is
  // safe to call for any booking: it locks instead for anything unpaid, starting
  // later, or already finished.
  await syncStationsForBooking(supabase, newBooking.id);

  // A session entered after the fact is created already completed, so it never
  // passes through the status change that normally awards points.
  if (String(resolvedBooking.status ?? "").toLowerCase() === "completed") {
    await awardPointsForBooking(supabase, {
      id: newBooking.id,
      cafe_id: String(resolvedBooking.cafe_id || ""),
      customer_phone: (resolvedBooking.customer_phone as string | null) ?? null,
      user_id: (resolvedBooking.user_id as string | null) ?? null,
      booking_date: (resolvedBooking.booking_date as string | null) ?? null,
    });
  }

  return NextResponse.json({ success: true, bookingId: newBooking.id });
}
