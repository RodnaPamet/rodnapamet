import { lineAt, type Finding, type Rule } from '../rule.ts';

/** Files that exist only to hold a secret or to sign an app. */
const SECRET_FILE =
  /(?:^|\/)(?:\.env(?!\.example$)(?:\..+)?|.+\.(?:pem|p8|p12|pfx|jks|keystore|mobileprovision|kdbx)|id_(?:rsa|ed25519)|google-services\.json|GoogleService-Info\.plist)$/u;

/** Formats of well-known keys. GitHub's own scanner runs too; this one also works before a push. */
const KEY =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bgh[pousr]_[A-Za-z0-9]{36,}|\bgithub_pat_\w{50,}|\bAIza[\w-]{35}\b|\bxox[abprs]-[\w-]{10,}|\b[sr]k_live_\w{16,}|\bsk-ant-[\w-]{20,}|\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{15,}/gu;

/** A password inside an address, unless it is for a database on this computer. */
const ADDRESS =
  /\b[a-z][a-z0-9+]*:\/\/[^\s:/@'"`$<>{}]+:[^\s/@'"`$<>{}]+@(?!localhost\b|127\.0\.0\.1\b|postgres\b)[^\s'"`]+/gu;

/** A name such as "password" given a fixed value of 8 characters or more. */
const ASSIGNMENT =
  /(?:password|passwd|secret|api_?key|access_?key|private_?key|auth_?token)["']?\s*(?:[:=]|=>)\s*(["'])(?!\s)[^"'\s$<>{}]{8,}\1/giu;

const BINARY = /\.(?:png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|mp[34]|webm|m4a|ogg|pdf|zip|gz)$/iu;
const LOCK_FILE = 'pnpm-lock.yaml';

export const secrets: Rule = {
  id: 'R13',
  title: 'No secrets in the repository',
  measure(repository) {
    const findings = repository.files.flatMap((file): Finding[] => {
      if (SECRET_FILE.test(file)) return [{ file, line: 1, excerpt: 'file that holds secrets' }];
      if (BINARY.test(file) || file === LOCK_FILE) return [];
      const text = repository.read(file);
      return [KEY, ADDRESS, ASSIGNMENT].flatMap((pattern) =>
        [...text.matchAll(pattern)].map(({ index, 0: match }) => ({
          file,
          line: lineAt(text, index),
          // The log of a public repository is public too, so the secret itself is not repeated.
          excerpt: `${match.slice(0, 12)}… (${match.length} characters)`,
        })),
      );
    });
    return { inspected: repository.files.length, findings };
  },
};
