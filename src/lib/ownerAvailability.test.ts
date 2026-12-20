import { describe, expect, it } from 'vitest';
import { floorState, passStatus } from './ownerAvailability';

describe('membership deadlines', () => {
  const deadline = '2026-12-12T12:00:00+05:30';
  const now = Date.parse('2026-12-12T06:30:00Z');
  it('expires at the exact deadline even when the stored status has not changed', () => {
    expect(passStatus('active', deadline, now - 1)).toBe('active');
    expect(passStatus('active', deadline, now)).toBe('expired');
    expect(passStatus('active', deadline, now + 1)).toBe('expired');
  });
  it('preserves inactive statuses and rejects malformed deadlines', () => {
    expect(passStatus('cancelled', deadline, now)).toBe('cancelled');
    expect(passStatus('expired', deadline, now - 1)).toBe('expired');
    expect(passStatus('active', 'invalid', now)).toBe('expired');
  });
});

describe('station readiness', () => {
  it('requires a positive heartbeat for idle PCs only', () => {
    expect(floorState(false, false, false, true, false)).toBe('Offline');
    expect(floorState(false, false, false, true)).toBe('Unverified');
    expect(floorState(false, false, false, true, true)).toBe('Free');
    expect(floorState(false, false, false, false)).toBe('Free');
  });
  it('preserves sessions, power and maintenance states during an outage', () => {
    expect(floorState(false, false, true, true, false)).toBe('In use');
    expect(floorState(false, true, false, true, false)).toBe('Off');
    expect(floorState(true, true, false, true, false)).toBe('Maintenance');
  });
});
