import { notFound } from 'next/navigation';
import { describeWhole, WholePage } from '../../../../src/places/WholePage.tsx';
import { isRegion } from '../../../../src/regions.ts';
import { municipalitiesOf } from '../../../../src/server/places.ts';
import type { Whole } from '../../../../src/shell/site-map.ts';

/** Made when somebody first asks for it, because the images of the site are built without a database. */
export const generateStaticParams = () => [];
export const revalidate = 1800;

type Props = PageProps<'/[locale]/oblast/[slug]'>;

export const generateMetadata = async ({ params }: Props) => describeWhole(await read(params));

export default async function Page({ params }: Props) {
  const whole = await read(params);
  return <WholePage whole={whole} municipalities={await municipalitiesOf(whole)} />;
}

async function read(params: Props['params']): Promise<Whole> {
  const { slug } = await params;
  return isRegion(slug) ? { kind: 'region', slug } : notFound();
}
