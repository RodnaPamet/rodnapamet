import {
  isPluralElement,
  isPoundElement,
  isLiteralElement,
  isSelectElement,
  isTagElement,
  parse,
  type MessageFormatElement,
} from '@formatjs/icu-messageformat-parser';
import type { Finding, Rule } from '../rule.ts';

const MESSAGES = /^(.*\/)?messages\/([a-z]{2})\.json$/u;
/** Bulgarian is written first; every other language is compared with it. */
const SOURCE = 'bg';
const LANGUAGES = ['bg', 'en'] as const;

export const translations: Rule = {
  id: 'R7',
  title: 'Every language has the same texts and placeholders',
  measure(repository) {
    const folders = new Set(
      repository.files.flatMap((file) => {
        const match = MESSAGES.exec(file);
        return match ? [`${match[1] ?? ''}messages`] : [];
      }),
    );
    let inspected = 0;
    const findings: Finding[] = [];
    for (const folder of folders) {
      const [source, ...others] = [SOURCE, ...LANGUAGES.filter((code) => code !== SOURCE)].map(
        (code) => {
          const file = `${folder}/${code}.json`;
          if (repository.files.includes(file))
            return { file, texts: flatten(repository.read(file)) };
          findings.push({ file, line: 1, excerpt: 'file is missing' });
          return { file, texts: new Map<string, string>() };
        },
      );
      inspected += source?.texts.size ?? 0;
      for (const other of others) if (source) findings.push(...compare(source, other));
    }
    return { inspected, findings };
  },
};

interface Language {
  readonly file: string;
  readonly texts: ReadonlyMap<string, string>;
}

function compare(source: Language, other: Language): Finding[] {
  const problem = (file: string, excerpt: string): Finding => ({ file, line: 1, excerpt });
  const found: Finding[] = [];
  for (const [key, text] of source.texts) {
    const translated = other.texts.get(key);
    const wanted = placeholders(text);
    if (wanted === undefined) found.push(problem(source.file, `${key}: cannot be parsed`));
    if (translated === undefined) {
      found.push(problem(other.file, `${key}: missing`));
      continue;
    }
    if (text.trim() !== '' && translated.trim() === '') {
      found.push(problem(other.file, `${key}: empty`));
    }
    const got = placeholders(translated);
    if (got === undefined) found.push(problem(other.file, `${key}: cannot be parsed`));
    else if (wanted !== undefined && got !== wanted) {
      found.push(problem(other.file, `${key}: has {${got}}, expected {${wanted}}`));
    }
  }
  for (const key of other.texts.keys()) {
    if (!source.texts.has(key)) found.push(problem(other.file, `${key}: not in ${source.file}`));
  }
  return found;
}

function flatten(json: string): Map<string, string> {
  const texts = new Map<string, string>();
  const visit = (value: unknown, key: string): void => {
    if (typeof value === 'object' && value !== null) {
      for (const [name, inner] of Object.entries(value))
        visit(inner, key ? `${key}.${name}` : name);
    } else {
      texts.set(key, String(value));
    }
  };
  visit(JSON.parse(json), '');
  return texts;
}

/** Names of all arguments and tags, sorted, or undefined when the text is not valid ICU. */
function placeholders(text: string): string | undefined {
  const names = new Set<string>();
  const visit = (elements: readonly MessageFormatElement[]): void => {
    for (const element of elements) {
      if (isLiteralElement(element) || isPoundElement(element)) continue;
      names.add(isTagElement(element) ? `<${element.value}>` : element.value);
      if (isTagElement(element)) visit(element.children);
      if (isPluralElement(element) || isSelectElement(element)) {
        for (const option of Object.values(element.options)) visit(option.value);
      }
    }
  };
  try {
    visit(parse(text));
  } catch {
    return undefined;
  }
  return [...names].toSorted().join(', ');
}
