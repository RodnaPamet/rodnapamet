import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isSolved, type Task } from '@rodnapamet/contracts';

/** About 65,000 tries, which take a telephone less than a second. */
const EASIEST = 16;
/** Eight times as many. Harder ones would shut out people with an old telephone, not programs. */
const HARDEST = 19;
/** Long enough for any device, and too short to do many tasks ahead. */
const SECONDS = 600;

/** A challenge: until when it is good (4), how many zeros (1), chance (8), and our seal (16 bytes). */
const [SEALED, LENGTH] = [13, 29];
const ANSWER = /^(?<challenge>[\w-]{39})\.\d{1,15}$/u;

/**
 * Makes a task for one question. It is one zero harder each time that the requests beyond the free ones
 * have doubled. We keep nothing of it, because the challenge itself carries what we have to know.
 */
export function newTask(secret: string, question: readonly string[], tooMany: number): Task {
  const zeros = Math.min(HARDEST, EASIEST + Math.floor(Math.log2(tooMany)));
  const rest = Buffer.alloc(SEALED);
  rest.writeUInt32BE(now() + SECONDS);
  rest.writeUInt8(zeros, 4);
  randomBytes(8).copy(rest, 5);
  const challenge = Buffer.concat([rest, sealOf(secret, question, rest)]).toString('base64url');
  return { challenge, zeros };
}

/** Which task was done for this question, and how long we have to remember that it was. */
export function readAnswer(
  secret: string,
  question: readonly string[],
  answer: string | null,
): { readonly task: string; readonly seconds: number } | undefined {
  const { challenge } = ANSWER.exec(answer ?? '')?.groups ?? {};
  if (answer === null || challenge === undefined) return undefined;
  const task = Buffer.from(challenge, 'base64url');
  const rest = task.subarray(0, SEALED);
  if (!timingSafeEqual(task.subarray(SEALED), sealOf(secret, question, rest))) return undefined;
  const seconds = task.readUInt32BE() - now();
  if (seconds <= 0 || !isSolved(answer, task.readUInt8(4))) return undefined;
  // Two spellings of the last letter can mean the same bytes, so the bytes are what counts.
  return { task: task.toString('hex'), seconds };
}

const now = () => Math.floor(Date.now() / 1000);

const sealOf = (secret: string, question: readonly string[], rest: Buffer) =>
  createHmac('sha256', secret)
    .update(JSON.stringify(['task', question, rest.toString('hex')]))
    .digest()
    .subarray(0, LENGTH - SEALED);
