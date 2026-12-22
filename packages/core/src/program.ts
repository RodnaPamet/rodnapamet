import { whereItBroke } from '@rodnapamet/domain';
import { takeOverConsole, writeLog } from './log.ts';
import { isServer, SettingsError, type Environment } from './settings.ts';

/**
 * The first thing that every program does. Either it has all its settings, or it ends here and says
 * which ones are wrong. On a server it also stops libraries from printing the texts of errors.
 */
export function begin<Settings>(
  read: (environment: Environment) => Settings,
  environment: Environment = process.env,
): Settings {
  if (isServer(environment)) takeOverConsole();
  try {
    return read(environment);
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    // This text has no values, so it may be shown.
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

/** Ends the program after a mistake that nobody caught, with a line in the log in place of its text. */
export function endAfterMistakes(environment: Environment = process.env): void {
  if (!isServer(environment)) return;
  process.on('uncaughtException', (error: unknown) => {
    writeLog({ broken: whereItBroke(error) });
    process.exit(1);
  });
}
