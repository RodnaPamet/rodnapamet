import { Refusal } from '@rodnapamet/contracts';
import { isGuessable } from '@rodnapamet/domain';
import common from '../../data/common-passwords.json' with { type: 'json' };

/** Those that programs try first, as far as our own rules do not refuse them anyway. */
const COMMON: ReadonlySet<string> = new Set(common.split(' '));

/** Refuses a new password that others would soon find. The contract looks after its length. */
export function refuseEasy(password: string, email: string): void {
  if (COMMON.has(password.toLowerCase()) || isGuessable(password, email)) throw wrongPassword();
}

export const wrongPassword = () => new Refusal('bad_request', { fields: ['body.password'] });
