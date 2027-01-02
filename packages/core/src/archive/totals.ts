import { countEntries, type Database, type EntriesCounted } from '@rodnapamet/db';
import {
  DECADES_ASKED,
  decadesAsked,
  facetsAsked,
  INTERVIEW_FORMS,
  ITEM_KINDS,
  VISITOR,
  yearOfDecade,
  type Choices,
  type InterviewForm,
  type ItemKind,
} from '@rodnapamet/domain';

/** How much there is of each part of the archive. What has nothing is left out. */
export interface ArchiveTotals<Area> {
  readonly areas: (EntriesCounted & Area)[];
  /** By their first years. */
  readonly decades: (EntriesCounted & { readonly from: number })[];
  readonly kinds: (EntriesCounted & { readonly kind: ItemKind })[];
  readonly forms: (EntriesCounted & { readonly form: InterviewForm })[];
}

/** For whoever wants to look around. An item that nobody may see is in none of the numbers. */
export const totalsOfArchive = <Area extends { readonly id: string }>(
  /** Municipalities, regions or lands. */
  areas: readonly Area[],
  { database }: { readonly database: Pick<Database, 'withViewer'> },
): Promise<ArchiveTotals<Area>> =>
  database.withViewer(VISITOR, async (tx) => {
    const parts = {
      areas: areas.map((area) => ({ facet: theFacet({ area: area.id }), part: area })),
      decades: decadesAsked(DECADES_ASKED.first, DECADES_ASKED.last).map((facet) => ({
        facet,
        part: { from: yearOfDecade(facet) },
      })),
      kinds: ITEM_KINDS.map((kind) => ({ facet: theFacet({ kind }), part: { kind } })),
      forms: INTERVIEW_FORMS.map((form) => ({ facet: theFacet({ form }), part: { form } })),
    };
    const counts = await countEntries(
      tx,
      Object.values(parts).flatMap((each) => each.map(({ facet }) => facet)),
    );
    const counted = <Part>(each: readonly { readonly facet: string; readonly part: Part }[]) =>
      each.flatMap(({ facet, part }) => {
        const count = counts.get(facet);
        return count ? [{ ...part, ...count }] : [];
      });
    return {
      areas: counted(parts.areas),
      decades: counted(parts.decades),
      kinds: counted(parts.kinds),
      forms: counted(parts.forms),
    };
  });

/** Of a single choice. */
const theFacet = (choice: Choices): string => facetsAsked(choice).join('');
