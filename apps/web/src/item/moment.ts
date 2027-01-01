import type { Moment } from '@rodnapamet/ui';

/** What stands behind the # of an address that leads to a place in a recording: "#2-125", the second part at 2:05. */
export const wayTo = ({ part, second }: Moment): string => `#${String(part + 1)}-${String(second)}`;

/** The place to which it leads, if it is one. */
export function momentBehind(hash: string): Moment | undefined {
  const [, part, second] = /^(\d{1,2})-(\d{1,5})$/.exec(hash) ?? [];
  return part === undefined ? undefined : { part: Number(part) - 1, second: Number(second) };
}

/** Whether somebody has come to a place. A browser goes to a little before the one that it was asked for. */
export const isHeardBy = (place: Moment, heard: Moment): boolean =>
  place.part < heard.part || (place.part === heard.part && place.second <= heard.second + 0.5);
