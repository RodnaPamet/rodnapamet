import { notFound } from 'next/navigation';
import { cache } from 'react';
import { describeItem, ItemPage, type ItemShown } from '../../../../src/item/ItemPage.tsx';
import { openPublicItem } from '../../../../src/server/archive.ts';
import { findSettlement } from '../../../../src/server/places.ts';

/** Made when somebody first asks for it, because the images of the site are built without a database. */
export const generateStaticParams = () => [];
/** For no longer than cache-handler.ts keeps it. */
export const revalidate = 60;

type Props = PageProps<'/[locale]/arhiv/[item]'>;

export const generateMetadata = async ({ params }: Props) => describeItem(await read(params));

export default async function Page({ params }: Props) {
  return <ItemPage {...await read(params)} />;
}

const read = async (params: Props['params']) => (await find((await params).item)) ?? notFound();

/** The proxy lets nobody through for whom there is no page. This one asks again, in case that it was taken away meanwhile. */
const find = cache(async (id: string): Promise<ItemShown | undefined> => {
  const item = await openPublicItem(id);
  if (!item) return undefined;
  const places: Record<string, ItemShown['places'][number]> = {};
  for (const number of item.settlements) {
    const settled = await findSettlement(number);
    // Two villages may be one today.
    if (settled) places[settled.settlement.id] = settled;
  }
  return { id, item, places: Object.values(places) };
});
