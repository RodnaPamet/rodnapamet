/**
 * What a locked program may not ask the kernel for: a connection to anybody, or a look into another program.
 * io_uring is among them because it opens connections without asking for them by name.
 */
const REFUSED = {
  x64: { socket: 41, connect: 42, ptrace: 101, readOther: 310, writeOther: 311, ioUring: 425 },
  arm64: { socket: 198, connect: 203, ptrace: 117, readOther: 270, writeOther: 271, ioUring: 425 },
} as const;

/** How the kernel calls these processors: AUDIT_ARCH_X86_64 and AUDIT_ARCH_AARCH64. */
const PROCESSOR = { x64: 0xc000003e, arm64: 0xc00000b7 } as const;

export type Processor = keyof typeof PROCESSOR;

export const isProcessor = (name: string): name is Processor => name in PROCESSOR;

/** Reading a word of the question, comparing it, and answering, in the language of these filters (classic BPF). */
const READ = 0x20;
const IS = 0x15;
const IS_AT_LEAST = 0x35;
const ANSWER = 0x06;

const ALLOWED = 0x7fff0000;
const KILLED = 0x80000000;
/** The question fails with EPERM, "you may not". */
const FORBIDDEN = 0x00050001;

/** The other way to number the questions on x64. Nobody uses it, but it would lead past the list. */
const OTHER_NUMBERS = 0x40000000;

/** The filter for seccomp, as "setpriv --seccomp-filter" reads it from a file. */
export function filterFor(processor: Processor): Buffer<ArrayBuffer> {
  const refused = Object.values(REFUSED[processor]);
  return Buffer.concat([
    // Where the question comes from stands behind its number.
    step(READ, 4),
    step(IS, PROCESSOR[processor], { ifSo: 1 }),
    step(ANSWER, KILLED),
    step(READ, 0),
    step(IS_AT_LEAST, OTHER_NUMBERS, { ifSo: refused.length + 1 }),
    ...refused.map((number, place) => step(IS, number, { ifSo: refused.length - place })),
    step(ANSWER, ALLOWED),
    step(ANSWER, FORBIDDEN),
  ]);
}

/** One step. "ifSo" and "ifNot" say how many of the next ones are left out. */
function step(code: number, value: number, { ifSo = 0, ifNot = 0 } = {}): Buffer<ArrayBuffer> {
  const bytes = Buffer.alloc(8);
  bytes.writeUInt16LE(code, 0);
  bytes.writeUInt8(ifSo, 2);
  bytes.writeUInt8(ifNot, 3);
  bytes.writeUInt32LE(value, 4);
  return bytes;
}
