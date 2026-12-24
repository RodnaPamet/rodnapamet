import { describe, expect, it } from 'vitest';
import { recoveryState } from './recovery.ts';

const at = (day: string, time = '08:00') => new Date(`2027-03-${day}T${time}:00Z`);
const OPENED = { approvedAt: null, objectedAt: null, finishedAt: null, droppedAt: null };
const APPROVED = { ...OPENED, approvedAt: at('01') };

describe('how far a recovery has come', () => {
  it('needs a second one of the team', () => {
    expect(recoveryState(OPENED, at('01'))).toEqual({ state: 'asked', until: null });
  });

  it.each([
    ['waiting', at('01'), at('08')],
    ['waiting', at('08', '07:59'), at('08')],
    ['ready', at('08'), at('31')],
    ['ready', at('31', '07:59'), at('31')],
    ['lapsed', at('31'), null],
  ])('is %s at %s', (state, now, until) => {
    expect(recoveryState(APPROVED, now)).toEqual({ state, until });
  });

  it('stands still after a no, until somebody has heard it and agrees again', () => {
    const refused = { state: 'refused', until: null };
    expect(recoveryState({ ...OPENED, objectedAt: at('02') }, at('20'))).toEqual(refused);
    expect(recoveryState({ ...APPROVED, objectedAt: at('02') }, at('20'))).toEqual(refused);
    const again = { ...APPROVED, objectedAt: at('02'), approvedAt: at('03') };
    expect(recoveryState(again, at('04'))).toEqual({ state: 'waiting', until: at('10') });
    // In the same moment it was the second one who came later.
    expect(recoveryState({ ...APPROVED, objectedAt: at('01') }, at('02')).state).toBe('waiting');
  });

  it('is over when it was finished or dropped, whatever happened before', () => {
    const refused = { ...APPROVED, objectedAt: at('02') };
    expect(recoveryState({ ...refused, finishedAt: at('09') }, at('10'))).toEqual({
      state: 'finished',
      until: null,
    });
    expect(recoveryState({ ...refused, droppedAt: at('09') }, at('10'))).toEqual({
      state: 'dropped',
      until: null,
    });
  });
});
