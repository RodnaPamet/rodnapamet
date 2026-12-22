import type { Broken } from '@rodnapamet/domain';

/** One line in the log for each request. It has no address, no member and nothing that was sent. */
export interface RequestRecord {
  readonly requestId: string;
  /** As in the contract, so without the ids that were asked for. */
  readonly route: string;
  readonly status: number;
  readonly milliseconds: number;
  readonly refusal?: string;
  readonly broken?: Broken;
}

/** One JSON object on each line, which every collector of logs understands. */
export const writeRecord = (record: RequestRecord) => {
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), ...record })}\n`);
};
