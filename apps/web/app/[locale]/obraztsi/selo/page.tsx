import { getLocale } from 'next-intl/server';
import { metadataOf } from '../../../../src/patterns/Sample.tsx';
import { TEXTS, useTexts } from '../../../../src/patterns/texts.ts';
import { Village } from '../../../../src/patterns/Village.tsx';

export const generateMetadata = async () => metadataOf(TEXTS[await getLocale()].village.name);

export default function Page() {
  return <Village here="/obraztsi/selo" village={useTexts().village} />;
}
