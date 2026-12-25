import { notFound } from 'next/navigation';
import { describeSettlement, SettlementPage } from '../../../../src/places/SettlementPage.tsx';
import { namesOfSettlement, neighboursOf, settlementOn } from '../../../../src/server/places.ts';

/** Made when somebody first asks for it, because the images of the site are built without a database. */
export const generateStaticParams = () => [];
export const revalidate = 3600;

type Props = PageProps<'/[locale]/selo/[settlement]'>;

export const generateMetadata = async ({ params }: Props) => describeSettlement(await read(params));

export default async function Page({ params }: Props) {
  const shown = await read(params);
  const [names, neighbours] = [
    await namesOfSettlement(shown.settlement.id),
    await neighboursOf(shown.settlement),
  ];
  return <SettlementPage {...shown} names={names} neighbours={neighbours} />;
}

async function read(params: Props['params']) {
  return (
    (await settlementOn({ pathname: '/selo/[settlement]', params: await params })) ?? notFound()
  );
}
