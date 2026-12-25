import { COUNTRIES_ABROAD, type CountryAbroad } from '@rodnapamet/domain';
import type { WrittenArea } from './areas.ts';

/** So many areas in one question, because Wikidata stops answering after a minute. */
const TOGETHER = 12;

/**
 * What to ask Wikidata, one file for each question. It knows a place of these areas in our sense if
 * the Bulgarian Wikipedia writes about it: that is where the names come from that families use.
 */
export function questionsFor(areas: readonly WrittenArea[]): Record<string, string> {
  const countries = Map.groupBy(areas, ({ country }) => country);
  return Object.fromEntries(
    [...countries].flatMap(([country, here]) =>
      partsOf(here).flatMap((part, at) => [
        [`places-${country}-${at + 1}.rq`, placesIn(part)],
        [`names-${country}-${at + 1}.rq`, namesIn(country, part)],
      ]),
    ),
  );
}

function partsOf(areas: readonly WrittenArea[]): (readonly WrittenArea[])[] {
  return Array.from({ length: Math.ceil(areas.length / TOGETHER) }, (_, at) =>
    areas.slice(at * TOGETHER, (at + 1) * TOGETHER),
  );
}

/** The unit itself, what lies in it, and what lies in one of its parts. */
const written = (areas: readonly WrittenArea[]) => `
  hint:Query hint:optimizer "None" .
  VALUES ?unit { ${areas.flatMap(({ units }) => units.map((unit) => `wd:${unit}`)).join(' ')} }
  { ?own schema:about ?unit . BIND(?unit AS ?place) }
  UNION { ?place wdt:P131 ?unit }
  UNION { ?part wdt:P131 ?unit . ?place wdt:P131 ?part }
  ?article schema:about ?place ; schema:isPartOf <https://bg.wikipedia.org/> ; schema:name ?title .`;

const placesIn = (areas: readonly WrittenArea[]) =>
  `SELECT DISTINCT ?place ?unit ?title ?kind ?point WHERE {${written(areas)}
  ?place wdt:P31 ?kind ; wdt:P625 ?point .
}
ORDER BY ?place ?unit ?kind ?point
`;

function namesIn(country: CountryAbroad, areas: readonly WrittenArea[]): string {
  const languages = ['bg', 'tr', COUNTRIES_ABROAD[country]].map((language) => `"${language}"`);
  return `SELECT DISTINCT ?place ?name (LANG(?name) AS ?language) ?from ?since ?until WHERE {${written(areas)}
  { ?place rdfs:label ?name . BIND("label" AS ?from) }
  UNION { ?place skos:altLabel ?name . BIND("alias" AS ?from) }
  UNION { ?place wdt:P1705 ?name . BIND("native" AS ?from) }
  UNION {
    ?place p:P1448 ?statement .
    ?statement ps:P1448 ?name .
    BIND("official" AS ?from)
    OPTIONAL { ?statement pq:P580 ?since }
    OPTIONAL { ?statement pq:P582 ?until }
  }
  FILTER(LANG(?name) IN (${[...new Set(languages)].join(', ')}))
}
ORDER BY ?place ?language ?from ?name ?since ?until
`;
}
