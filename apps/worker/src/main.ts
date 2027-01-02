import { systemClock } from '@rodnapamet/core/clock';
import { s3Files } from '@rodnapamet/core/files/s3';
import { writeLog } from '@rodnapamet/core/log';
import { smtpPost } from '@rodnapamet/core/mail/smtp';
import { begin, endAfterMistakes } from '@rodnapamet/core/program';
import { localConverters } from '@rodnapamet/core/converters/local';
import { s3Quarantine } from '@rodnapamet/core/quarantine/s3';
import { clamdScanner } from '@rodnapamet/core/scanner/clamd';
import { isServer, workerSettings } from '@rodnapamet/core/settings';
import { smsByLetter } from '@rodnapamet/core/sms';
import { openDatabase } from '@rodnapamet/db';
import { run } from './command.ts';

const settings = begin(workerSettings);
endAfterMistakes();
const stop = new AbortController();
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    stop.abort();
  });
}
const post = smtpPost(settings.mail);
const database = openDatabase(settings.database);
process.exitCode = await run(process.argv.slice(2), {
  database,
  tools: {
    files: s3Files(settings.files),
    quarantine: settings.uploads && s3Quarantine(settings.uploads),
    scanner: settings.scanner && clamdScanner(settings.scanner),
    converters: localConverters({
      isLocked: isServer(process.env),
      speech: settings.speech,
    }),
    post,
    sms: smsByLetter(post, settings.smsMailbox),
    clock: systemClock,
    teamMailbox: settings.teamMailbox,
    linkSecret: settings.linkSecret,
    siteUrl: settings.siteUrl,
  },
  log: writeLog,
  print: (line) => process.stdout.write(`${line}\n`),
  stop: stop.signal,
  ownerUrl: process.env['OWNER_DATABASE_URL'],
});
await database.close();
