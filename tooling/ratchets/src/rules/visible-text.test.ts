import { describe, expect, it } from 'vitest';
import { excerpts, repositoryOf } from '../../tests/memory.ts';
import { visibleText } from './visible-text.ts';

const check = (text: string) => excerpts(visibleText, { 'apps/web/src/a.tsx': text });

describe('R8 visible text', () => {
  it.each([
    ['text on a page', '<p>Welcome</p>;', 'Welcome'],
    ['a string on a page', "<p>{'Welcome'}</p>;", "'Welcome'"],
    ['text in a fragment', "<>{'Welcome'}</>;", "'Welcome'"],
    ['a choice between texts', "<p>{open ? t('x') : ('Closed')}</p>;", "'Closed'"],
    ['a fallback', "<p>{name ?? 'Nobody'}</p>;", "'Nobody'"],
    ['a joined text', "<p>{'Hello ' + name}</p>;", "'Hello '"],
    ['a template', '<p>{`${name} was born`}</p>;', '} was born`'],
    ['an image description', '<img alt="A house" />;', '"A house"'],
    ['a spoken label', "<b aria-label={'Close'} />;", "'Close'"],
    ['Cyrillic anywhere', "throw new Error('Грешка');", "'Грешка'"],
  ])('finds %s', (_name, text, excerpt) => {
    expect(check(text)).toEqual([excerpt]);
  });

  it.each([
    ['translated text', "<p>{t('home.title')}</p>;"],
    ['punctuation and numbers', '<p>2 – 3 …</p>;'],
    ['a class name', '<p className="title" id="top" />;'],
    ['a comparison', "<p>{kind === 'village' ? a : b}</p>;"],
    ['a condition', "<p>{'x' ? a : b}</p>;"],
    ['a technical string', "const kind = 'village';"],
    ['Cyrillic in a comment', '// Сборникъ\nf();'],
  ])('accepts %s', (_name, text) => {
    expect(check(text)).toEqual([]);
  });

  it('inspects what can show text, not tests or the domain', () => {
    const files = {
      'apps/web/app/page.tsx': '',
      'packages/ui/src/a.tsx': '',
      'packages/ui/src/a.test.tsx': "f('Иван');",
      'packages/domain/src/names.ts': "f('Иван');",
      'apps/web/next.config.ts': '',
    };
    expect(visibleText.measure(repositoryOf(files))).toEqual({ inspected: 2, findings: [] });
  });
});
