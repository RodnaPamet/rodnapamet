import { readFileSync } from 'node:fs';
import path from 'node:path';
import { findBase, openGit, readAt } from '@rodnapamet/repository';
import { askNpm, checkNewPackages } from './new-packages.ts';

const root = path.join(import.meta.dirname, '../../..');
const git = openGit(root);
const base = findBase(git, process.env['RATCHET_BASE'] ?? 'origin/main');

process.exitCode = await checkNewPackages({
  read: (file) => readFileSync(path.join(root, file), 'utf8'),
  readBefore: (file) => readAt(git, base, file),
  askForDates: askNpm,
  now: new Date(),
  print: console.log,
});
