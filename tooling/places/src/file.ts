import type { Catalogue } from '@rodnapamet/domain';

/** The text of the catalogue file: one place on each line, so that a change is a readable one. */
export function textOf({ validOn, regions, municipalities, settlements }: Catalogue): string {
  const list = (name: string, items: readonly object[]) =>
    `  ${JSON.stringify(name)}: [\n${items.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`;
  return `{\n${[
    `  "source": ${JSON.stringify(SOURCE)}`,
    `  "validOn": ${JSON.stringify(validOn)}`,
    list('regions', regions),
    list('municipalities', municipalities),
    list('settlements', settlements),
  ].join(',\n')}\n}\n`;
}

/** The terms ask for the source to be named wherever the information goes. */
const SOURCE = 'Национален статистически институт (НСИ), www.nsi.bg';
