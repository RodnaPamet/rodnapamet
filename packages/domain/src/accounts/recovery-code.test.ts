import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { newRecoveryCode, recoveryCodeIn } from './recovery-code.ts';

const CODE = 'ABCE-HKMP-TXY2-3479';

/** A code for each row of choices. */
const codes = fc
  .array(fc.nat({ max: 17 }), { minLength: 16, maxLength: 16 })
  .map((choices) => newRecoveryCode(() => choices.shift() ?? 0));

describe('a recovery code', () => {
  it('has four groups of four signs, and none that looks like another', async () => {
    let next = 0;
    expect(newRecoveryCode((limit) => next++ % limit)).toBe('ABCE-HKMP-TXY2-3456');
    await fc.assert(
      fc.property(codes, (code) => {
        expect(code).toMatch(/^[A-Z2-9]{4}(?:-[A-Z2-9]{4}){3}$/u);
        expect(code).not.toMatch(/[018DGIJLNOQRSUVWZ]/u);
      }),
    );
  });

  it('can use every sign', () => {
    const signs = Array.from({ length: 18 }, (_, place) => newRecoveryCode(() => place)[0]);
    expect(new Set(signs).size).toBe(18);
  });

  it('is found however it is typed', async () => {
    await fc.assert(
      fc.property(codes, fc.constantFrom('', ' ', '-', ' – '), (code, between) => {
        expect(recoveryCodeIn(` ${code.toLowerCase().replaceAll('-', between)} `)).toBe(code);
      }),
    );
  });

  it('is found when it is typed on a Bulgarian keyboard', () => {
    expect(recoveryCodeIn('АВСЕ НКМР ТХУ2 3479')).toBe(CODE);
    expect(recoveryCodeIn('авсенкмртху23479')).toBe(CODE);
  });

  it.each([
    ['too short', 'ABCE-HKMP-TXY2-347'],
    ['too long', `${CODE}9`],
    ['with a sign that we never use', 'ABCE-HKMP-TXY2-3478'],
    ['with a letter that we never use', 'ЖBCE-HKMP-TXY2-3479'],
    ['a code from an app', '123456'],
    ['empty', ''],
  ])('is not what is %s', (_, typed) => {
    expect(recoveryCodeIn(typed)).toBeUndefined();
  });
});
