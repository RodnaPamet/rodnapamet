import { getLocale } from 'next-intl/server';
import { metadataOf } from '../../../../src/patterns/Sample.tsx';
import { TEXTS, useTexts } from '../../../../src/patterns/texts.ts';
import { Village } from '../../../../src/patterns/Village.tsx';

export const generateMetadata = async () => metadataOf(TEXTS[await getLocale()].emptyVillage.name);

export default function Page() {
  return <Village here="/obraztsi/prazno-selo" village={useTexts().emptyVillage} />;
}
