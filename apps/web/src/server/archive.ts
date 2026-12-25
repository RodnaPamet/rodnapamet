import { Refusal, type AnnouncedFile } from '@rodnapamet/contracts';
import * as archive from '@rodnapamet/core/archive';
import { systemClock } from '@rodnapamet/core/clock';
import type { Quarantine } from '@rodnapamet/core/quarantine';
import { s3Quarantine } from '@rodnapamet/core/quarantine/s3';
import type { Member } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';
import { once } from './once.ts';
import { settings } from './settings.ts';

/** Nothing here reads a file. They go straight from the browser to the storage. */
const quarantine = once((): Quarantine => {
  const { uploads } = settings();
  if (!uploads) throw new Refusal('unavailable');
  return s3Quarantine(uploads);
});

const tools = () => ({
  database: openedDatabase(),
  clock: systemClock,
  quarantine: quarantine(),
});

export const announceFile = (member: Member, item: string, file: AnnouncedFile) =>
  archive.beginFile(member, { item, ...file }, tools());

export const askForAddresses = (member: Member, file: string, parts: readonly number[]) =>
  archive.addressesOf(member, { file, parts }, tools());

export const fileHasArrived = (member: Member, id: string) =>
  archive.finishFile(member, id, tools());

/** Works without the storage too. */
export const removeFile = (member: Member, id: string) =>
  archive.removeFile(member, id, { database: openedDatabase() });
