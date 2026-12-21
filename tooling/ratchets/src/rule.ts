import type { Repository } from '@rodnapamet/repository';

/** One place that breaks a rule. */
export interface Finding {
  readonly file: string;
  readonly line: number;
  /** The offending code or text, on one line. An exemption names it, so that it covers only this. */
  readonly excerpt: string;
}

export interface Measurement {
  /** How many things the rule looked at. A rule that looked at nothing has proved nothing. */
  readonly inspected: number;
  readonly findings: readonly Finding[];
}

export interface Rule {
  /** Number in section 6 of the roadmap. */
  readonly id: `R${number}`;
  readonly title: string;
  readonly measure: (repository: Repository) => Measurement;
}

export function lineAt(text: string, position: number): number {
  return text.slice(0, position).split('\n').length;
}

/** Shortens code to one line that still identifies it. */
export function excerptOf(text: string): string {
  const line = text.replace(/\s+/gu, ' ').trim();
  return line.length > 120 ? `${line.slice(0, 119)}…` : line;
}
