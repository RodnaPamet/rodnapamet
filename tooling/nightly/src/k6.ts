import { existsSync } from 'node:fs';
import path from 'node:path';

const VERSION = 'v1.8.3';

/**
 * Says where k6 is and builds it when it is not there yet. Go compares what it downloads with the
 * public list of checksums.
 */
export function prepareK6(cache: string, go: (words: string[], folder: string) => void): string {
  const folder = path.join(cache, 'rodnapamet', `k6-${VERSION}`);
  const program = path.join(folder, 'k6');
  if (!existsSync(program)) go(['install', `go.k6.io/k6@${VERSION}`], folder);
  return program;
}
