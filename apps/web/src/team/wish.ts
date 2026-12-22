import type { MemberWish } from '@rodnapamet/contracts';
import { bulgarianMobile, isEmailAddress } from '@rodnapamet/domain';

const ACCOUNT_NUMBER = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/iu;

export const isAccountNumber = (text: string): boolean => ACCOUNT_NUMBER.test(text);

/** Three kinds of question go in one field, because each of them looks different. */
export function wishOf(text: string): MemberWish | undefined {
  const words = text.trim();
  if (isEmailAddress(words)) return { by: 'email', email: words };
  if (isAccountNumber(words)) return { by: 'id', id: words.toLowerCase() };
  const phone = bulgarianMobile(words);
  return phone === undefined ? undefined : { by: 'phone', phone };
}
