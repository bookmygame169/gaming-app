/** One query a route made, as the fake database saw it. */
export type FakeCall = {
  table: string;
  op: "select" | "insert" | "update" | "delete" | "upsert";
  columns: string;
  payload?: unknown;
  filters: Array<[method: string, ...args: unknown[]]>;
  range?: [number, number];
};

type Answer = { data?: unknown; error?: { message: string } | null; count?: number };

/**
 * A stand-in for the Supabase client in route tests. `answer` says what each
 * query returns; `calls` keeps every query for the test to check.
 */
export function fakeSupabase(answer: (call: FakeCall) => Answer | undefined) {
  const calls: FakeCall[] = [];

  const from = (table: string) => {
    const call: FakeCall = { table, op: "select", columns: "", filters: [] };
    const query: unknown = new Proxy(
      {},
      {
        get(_target, method: string) {
          if (method === "then") {
            calls.push(call);
            const result = { data: null, error: null, ...answer(call) };
            return (resolve: (value: unknown) => void) => resolve(result);
          }
          return (...args: unknown[]) => {
            if (method === "select") call.columns = String(args[0] ?? "");
            else if (["insert", "update", "delete", "upsert"].includes(method)) {
              call.op = method as FakeCall["op"];
              call.payload = args[0];
            } else if (method === "range") call.range = args as [number, number];
            else call.filters.push([method, ...args]);
            return query;
          };
        },
      }
    );
    return query;
  };

  return { client: { from }, calls };
}
