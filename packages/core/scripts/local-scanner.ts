import { DEVELOPMENT } from '../src/settings.ts';
import { scannerServer } from '../src/testing/scanner.ts';

// A virus scanner for developers. It knows only the harmless file with which people try scanners.
const { hostname, port } = new URL(DEVELOPMENT.SCANNER_URL);

scannerServer().listen(Number(port), hostname, () => {
  process.stdout.write(`Waiting for files at ${hostname}:${port}. Ctrl+C ends it.\n`);
});
