import type { Finding, Rule } from '../rule.ts';

const REGISTER = 'docs/provenance.md';
const ASSET =
  /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|mp[34]|webm|m4a|ogg|wav|pdf|csv|tsv|geojson|topojson|pmtiles|pbf|glb|gltf)$/iu;
/** Lists of places, names and the like are third-party work too, whatever their format. */
const DATA = /\/data\/.+\.json$/u;
/** The browser tests take these pictures of our own pages. */
const OURS = /^apps\/web\/browser\/golden\/[^/]+\.png$/u;

export const provenance: Rule = {
  id: 'R15',
  title: 'Every image, font, recording and dataset has a known source and licence',
  measure(repository) {
    const assets = repository.files.filter(
      (file) => (ASSET.test(file) || DATA.test(file)) && !OURS.test(file),
    );
    const entries = repository.files.includes(REGISTER)
      ? readRegister(repository.read(REGISTER))
      : new Map<string, Entry>();
    // A folder whose files are all made in one go from the same sources has one row, with a "/" behind.
    const folders = [...entries.keys()].filter((entry) => entry.endsWith('/'));
    const missing = assets
      .filter((file) => !entries.has(file) && !folders.some((folder) => file.startsWith(folder)))
      .map((file): Finding => ({ file, line: 1, excerpt: `no entry in ${REGISTER}` }));
    const wrong = [...entries].flatMap(([file, entry]): Finding[] => {
      const report = (problem: string) => [
        { file: REGISTER, line: entry.line, excerpt: `${file}: ${problem}` },
      ];
      if (
        !assets.some((asset) => asset === file || (file.endsWith('/') && asset.startsWith(file)))
      ) {
        return report('no such file');
      }
      if (!entry.source) return report('source is empty');
      if (!entry.licence || /\bunknown\b/iu.test(entry.licence))
        return report('licence is unknown');
      return [];
    });
    return { inspected: assets.length, findings: [...missing, ...wrong] };
  },
};

interface Entry {
  readonly line: number;
  readonly source: string;
  readonly licence: string;
}

/** Reads table rows of the form: | `path/to/file` | source | licence | ... */
function readRegister(markdown: string): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  for (const [index, row] of markdown.split('\n').entries()) {
    const match = /^\|\s*`([^`]+)`\s*\|([^|]*)\|([^|]*)\|/u.exec(row);
    if (!match) continue;
    const [, file = '', source = '', licence = ''] = match;
    entries.set(file, { line: index + 1, source: source.trim(), licence: licence.trim() });
  }
  return entries;
}
