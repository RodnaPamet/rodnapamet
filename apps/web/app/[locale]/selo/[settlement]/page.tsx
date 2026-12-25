import { notFound } from 'next/navigation';
import { describeSettlement, SettlementPage } from '../../../../src/places/SettlementPage.tsx';
import {
  neighboursOf,
  pastOfSettlement,
  settlementOn,
  stewardsOfSettlement,
} from '../../../../src/server/places.ts';

/** Made when somebody first asks for it, because the images of the site are built without a database. */
export const generateStaticParams = () => [];
/**
 * After ten minutes the next visitor still gets the old page while a new one is made. `expireTime` in
 * next.config.ts sees to it that nobody gets one older than an hour.
 */
export const revalidate = 600;

type Props = PageProps<'/[locale]/selo/[settlement]'>;

export const generateMetadata = async ({ params }: Props) => describeSettlement(await read(params));

export default async function Page({ params }: Props) {
  const shown = await read(params);
  const { id } = shown.settlement;
  const [past, stewards, neighbours] = [
    await pastOfSettlement(id),
    await stewardsOfSettlement(id),
    await neighboursOf(shown.settlement),
  ];
  return <SettlementPage {...shown} {...past} stewards={stewards} neighbours={neighbours} />;
}

async function read(params: Props['params']) {
  return (
    (await settlementOn({ pathname: '/selo/[settlement]', params: await params })) ?? notFound()
  );
}
