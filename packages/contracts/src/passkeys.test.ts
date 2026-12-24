import { describe, expect, it } from 'vitest';
import { addPasskey, signInWithPasskey } from './passkeys.ts';

const shown = { id: 'aB-_', clientDataJSON: 'eyJ9', authenticatorData: 'AAAA', signature: 'MEUC' };

describe('what a device says about a passkey', () => {
  it('comes in the letters that browsers use for bytes', () => {
    expect(signInWithPasskey.body.parse(shown)).toEqual(shown);
  });

  it.each([
    ['in other letters', { signature: 'ME+/' }],
    ['with nothing in it', { authenticatorData: '' }],
    ['as long as a book', { clientDataJSON: 'a'.repeat(4001) }],
  ])('is refused %s', (_, part) => {
    expect(signInWithPasskey.body.safeParse({ ...shown, ...part }).success).toBe(false);
  });

  it('is refused without the key, when it is new', () => {
    const { clientDataJSON, authenticatorData } = shown;
    const made = { clientDataJSON, authenticatorData };
    expect(addPasskey.body.safeParse(made).success).toBe(false);
    expect(addPasskey.body.safeParse({ ...made, publicKey: 'MFkw' }).success).toBe(true);
  });
});
