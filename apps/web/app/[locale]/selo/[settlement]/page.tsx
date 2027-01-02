import { notFound } from 'next/navigation';
import { describeSettlement, SettlementPage } from '../../../../src/places/SettlementPage.tsx';
import {
  neighboursOf,
  pastOfSettlement,
  settlementOn,
  stewardsOfSettlement,
} from '../../../../src/server/places.ts';
import { archiveOfSettlement } from '../../../../src/server/search.ts';

/** Made when somebody first asks for it, because the images of the site are built without a database. */
export const generateStaticParams = () => [];
/**
 * As at the page of an item, because this one shows what its archive holds. cache-handler.ts sees to it
 * that nobody gets an older one, and proxy.ts that no other cache keeps it.
 */
export const revalidate = 60;

type Props = PageProps<'/[locale]/selo/[settlement]'>;

export const generateMetadata = async ({ params }: Props) => describeSettlement(await read(params));

export default async function Page({ params }: Props) {
  const shown = await read(params);
  const { id } = shown.settlement;
  const [past, archive, stewards, neighbours] = [
    await pastOfSettlement(id),
    await archiveOfSettlement(id),
    await stewardsOfSettlement(id),
    await neighboursOf(shown.settlement),
  ];
  return <SettlementPage {...shown} {...past} {...{ archive, stewards, neighbours }} />;
}

async function read(params: Props['params']) {
  return (
    (await settlementOn({ pathname: '/selo/[settlement]', params: await params })) ?? notFound()
  );
}
