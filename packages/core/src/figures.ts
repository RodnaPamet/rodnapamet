import { countFigures, type Database, type SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, FIGURES, VISITOR, type Figure } from '@rodnapamet/domain';

/** Counts that this has happened, for the figures that we publish at the end of the year. */
export const countFigure = (
  tx: SystemTransaction,
  now: Date,
  ...figures: readonly Figure[]
): Promise<void> => countFigures(tx, Number(dayInBulgaria(now).slice(0, 4)), figures);

export interface FiguresOfYear {
  year: number;
  /** What is not among them has never happened in that year. */
  figures: Partial<Record<Figure, number>>;
}

/** The figures of the last years that are over, the latest first. */
const YEARS = 10;

export async function listFigures(
  database: Pick<Database, 'withViewer'>,
): Promise<FiguresOfYear[]> {
  const rows = await database.withViewer(VISITOR, (tx) =>
    tx.yearlyFigure.findMany({
      where: { name: { in: [...FIGURES] } },
      orderBy: [{ year: 'desc' }, { name: 'asc' }],
      take: YEARS * FIGURES.length,
    }),
  );
  return [...Map.groupBy(rows, ({ year }) => year)].map(([year, found]) => ({
    year,
    figures: Object.fromEntries(found.map(({ name, count }) => [name, count])),
  }));
}
