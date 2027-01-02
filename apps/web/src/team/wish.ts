import type { MemberWish } from '@rodnapamet/contracts';
import { itemIn } from '../reviews/address.ts';
import { bulgarianMobile, isEmailAddress, readSlipCode } from '@rodnapamet/domain';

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

/**
 * The same for the consents of somebody who calls. Then it can also be the code on their slip, or the address
 * of the page with the photograph or recording that they mean. Twelve digits that begin like a mobile number are taken for one: only one code in 20,000 begins so.
 */
export function consentsWishOf(
  text: string,
):
  | MemberWish
  | { readonly by: 'code'; readonly code: string }
  | { readonly by: 'item'; readonly item: string }
  | undefined {
  const item = text.includes('/') ? itemIn(text) : undefined;
  if (item !== undefined) return { by: 'item', item };
  const code = readSlipCode(text);
  return wishOf(text) ?? (code === undefined ? undefined : { by: 'code', code });
}
