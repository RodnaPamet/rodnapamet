import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { ItemShown } from '../../../../src/item/facts.ts';
import { describeItem, ItemPage } from '../../../../src/item/ItemPage.tsx';
import { openPublicItem } from '../../../../src/server/archive.ts';
import { findHomes, findSettlements } from '../../../../src/server/places.ts';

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
  const places = await findSettlements(item.settlements);
  if (item.kind !== 'audio') return { id, item, places };
  return { id, item, places, homes: await findHomes(item.speakers) };
});
