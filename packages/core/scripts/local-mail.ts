import { buffer } from 'node:stream/consumers';
import PostalMime from 'postal-mime';
import { SMTPServer } from 'smtp-server';
import { DEVELOPMENT } from '../src/settings.ts';

// A mail server for developers. It shows every letter and delivers none.
const { hostname, port } = new URL(DEVELOPMENT.SMTP_URL);

new SMTPServer({
  authOptional: true,
  disabledCommands: ['STARTTLS'],
  onData: (stream, { envelope }, done) => {
    const to = envelope.rcptTo.map(({ address }) => address).join(', ');
    buffer(stream)
      .then((bytes) => PostalMime.parse(bytes))
      .then(({ subject = '', text = '', replyTo = [] }) => {
        const answers = replyTo.map(({ address }) => address).join(', ');
        process.stdout.write(
          `\nTo: ${to}\nAnswers to: ${answers}\nSubject: ${subject}\n\n${text}\n`,
        );
        done();
      }, done);
  },
}).listen(Number(port), hostname, () => {
  process.stdout.write(`Waiting for letters at ${hostname}:${port}. Ctrl+C ends it.\n`);
});
