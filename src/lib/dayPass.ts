import { getIndiaDateString } from "@/lib/indiaTime";

/** A day pass is good until this hour, India time, on the day it is sold. */
export const DAY_PASS_END_HOUR_IST = 22;

/** The moment a day pass sold at `soldAt` stops working. */
export function getDayPassEndAt(soldAt: Date): Date {
  const hour = String(DAY_PASS_END_HOUR_IST).padStart(2, "0");
  return new Date(`${getIndiaDateString(soldAt)}T${hour}:00:00+05:30`);
}
