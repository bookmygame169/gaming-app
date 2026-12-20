/** A saved status can lag behind the pass deadline. Never reactivate a cancelled pass. */
export function passStatus<T extends string>(status: T, expiry: string | null | undefined, now: number): T | 'expired' {
  if (status !== 'active') return status;
  return expiry && Date.parse(expiry) > now ? status : 'expired';
}

export type FloorState = 'Free' | 'In use' | 'Maintenance' | 'Off' | 'Offline' | 'Unverified';

export function floorState(
  maintenance: boolean, poweredOff: boolean, occupied: boolean,
  isPc: boolean, online?: boolean
): FloorState {
  if (maintenance) return 'Maintenance';
  if (poweredOff) return 'Off';
  if (occupied) return 'In use';
  if (!isPc || online) return 'Free';
  return online === false ? 'Offline' : 'Unverified';
}
