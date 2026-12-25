import type { Catalogue } from '@rodnapamet/domain';
import { inLines } from './lists.ts';

/** The text of the file with the places of Bulgaria. */
export function textOf({ validOn, regions, municipalities, settlements }: Catalogue): string {
  return `{\n${[
    `  "source": ${JSON.stringify(SOURCE)}`,
    `  "validOn": ${JSON.stringify(validOn)}`,
    inLines('regions', regions),
    inLines('municipalities', municipalities),
    inLines('settlements', settlements),
  ].join(',\n')}\n}\n`;
}

/** The terms ask for the source to be named wherever the information goes. */
const SOURCE = 'Национален статистически институт (НСИ), www.nsi.bg';
