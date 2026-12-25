import { notFound } from 'next/navigation';
import {
  describeMunicipality,
  MunicipalityPage,
} from '../../../../../src/places/MunicipalityPage.tsx';
import { isRegion } from '../../../../../src/regions.ts';
import { findMunicipality, placesOf } from '../../../../../src/server/places.ts';

/** Made when somebody first asks for it, because the images of the site are built without a database. */
export const generateStaticParams = () => [];
export const revalidate = 3600;

type Props = PageProps<'/[locale]/oblast/[slug]/[municipality]'>;

export const generateMetadata = async ({ params }: Props) =>
  describeMunicipality(await read(params));

export default async function Page({ params }: Props) {
  const shown = await read(params);
  return <MunicipalityPage {...shown} places={await placesOf(shown.municipality.id)} />;
}

async function read(params: Props['params']) {
  const { slug, municipality: name } = await params;
  if (!isRegion(slug)) notFound();
  const whole = { kind: 'region', slug } as const;
  const municipality = await findMunicipality({ whole, slug: name });
  return municipality ? { whole, municipality } : notFound();
}
