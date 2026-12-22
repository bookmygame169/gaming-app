import { useMemo } from "react";

/**
 * Hands back the same object until one of its fields really changes.
 *
 * The console shares one big object with every screen. Built afresh on each
 * render it would redraw all of them each time; this keeps it still without a
 * hand-written list of every field in it. The fields must always be the same
 * ones in the same order, and handlers in it should come from useStableHandler.
 */
export function useStableValue<T extends object>(value: T): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo -- the fields themselves are the list
  return useMemo(() => value, Object.values(value));
}
