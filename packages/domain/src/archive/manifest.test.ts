import { describe, expect, it } from 'vitest';
import { RIGHTS } from './item.ts';
import { manifestOf, type Lent } from './manifest.ts';

const ADDRESS = 'https://old.example/api/items/7';

const lent = (more: Partial<Lent> = {}): Lent => ({
  ...{ address: ADDRESS, kind: 'book', title: 'История на селото', description: 'С карта.' },
  rights: 'expired',
  facts: [{ label: { bg: ['Кога'], en: ['When'] }, value: { bg: ['1899 г.'], en: ['1899'] } }],
  terms: { label: { bg: ['Права'] }, value: { bg: ['Свободно.'] } },
  homes: [
    { address: 'https://old.example/arhiv/7', language: 'bg' },
    { address: 'https://old.example/en/archive/7', language: 'en' },
  ],
  site: { address: 'https://old.example/', name: { bg: ['Архив'], en: ['Archive'] } },
  pages: [
    { number: 1, width: 2400, height: 1800 },
    { number: 2, width: 300, height: 400 },
  ],
  nameOfPage: (number) => ({ bg: [`Страница ${number}`] }),
  ...more,
});

const picture = (page: number, name: string, width: number, height: number) => ({
  id: `${ADDRESS}/pages/${page}/views/${name}`,
  ...{ type: 'Image', format: 'image/webp', width, height },
});

describe('a manifest', () => {
  it('says what stands on the page of the item, in every language', () => {
    expect(manifestOf(lent())).toMatchObject({
      '@context': 'http://iiif.io/api/presentation/3/context.json',
      ...{ id: `${ADDRESS}/manifest`, type: 'Manifest', label: { none: ['История на селото'] } },
      summary: { none: ['С карта.'] },
      metadata: [
        { label: { bg: ['Кога'], en: ['When'] }, value: { bg: ['1899 г.'], en: ['1899'] } },
      ],
      requiredStatement: { label: { bg: ['Права'] }, value: { bg: ['Свободно.'] } },
      homepage: [
        {
          ...{ id: 'https://old.example/arhiv/7', type: 'Text', format: 'text/html' },
          ...{ label: { none: ['История на селото'] }, language: ['bg'] },
        },
        { id: 'https://old.example/en/archive/7', language: ['en'] },
      ],
      provider: [
        {
          ...{ id: 'https://old.example/', type: 'Agent' },
          label: { bg: ['Архив'], en: ['Archive'] },
          homepage: [{ id: 'https://old.example/', type: 'Text' }],
        },
      ],
    });
    expect(manifestOf(lent({ description: null }))).not.toHaveProperty('summary');
  });

  it('has a canvas for each page, as large as the page, with the largest copy on it', () => {
    const { items, thumbnail } = manifestOf(lent());
    expect(thumbnail).toEqual([picture(1, 'small', 480, 360)]);
    expect(items[0]).toEqual({
      ...{ id: `${ADDRESS}/manifest/pages/1`, type: 'Canvas', label: { bg: ['Страница 1'] } },
      ...{ width: 2400, height: 1800, thumbnail: [picture(1, 'small', 480, 360)] },
      items: [
        {
          ...{ id: `${ADDRESS}/manifest/pages/1/pictures`, type: 'AnnotationPage' },
          items: [
            {
              ...{ id: `${ADDRESS}/manifest/pages/1/picture`, type: 'Annotation' },
              ...{ motivation: 'painting', target: `${ADDRESS}/manifest/pages/1` },
              body: picture(1, 'large', 2400, 1800),
            },
          ],
        },
      ],
    });
    expect(items).toHaveLength(2);
  });

  it('lays two pages of a book beside each other, and nothing else', () => {
    const behaviour = (more: Partial<Lent>) => manifestOf(lent(more)).behavior;
    expect(behaviour({})).toEqual(['paged']);
    expect(behaviour({ pages: lent().pages.slice(1) })).toEqual(['individuals']);
    for (const kind of ['photo', 'album', 'document', 'map'] as const)
      expect(behaviour({ kind }), kind).toEqual(['individuals']);
  });

  it('names the rights with an address that machines know', () => {
    for (const rights of RIGHTS)
      expect(manifestOf(lent({ rights })).rights, rights).toMatch(
        /^http:\/\/(?:rightsstatements\.org\/vocab|creativecommons\.org\/publicdomain)\//u,
      );
  });

  it('does not let a text of a person pass for HTML', () => {
    const { summary, metadata } = manifestOf(
      lent({
        description: '<img src=x>\n</img>',
        facts: [{ label: { bg: ['Източник'] }, value: { none: ['<b>', 'a < b', '<i> и'] } }],
      }),
    );
    expect(summary).toEqual({ none: ['<img src=x>\n</img> '] });
    expect(metadata[0]?.value).toEqual({ none: ['<b> ', 'a < b', '<i> и'] });
  });
});
