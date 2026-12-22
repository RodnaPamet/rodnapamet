import { getLocale } from 'next-intl/server';
import { FamilyTreePage } from '../../../../src/patterns/FamilyTreePage.tsx';
import { metadataOf } from '../../../../src/patterns/Sample.tsx';
import { TEXTS } from '../../../../src/patterns/texts.ts';

export const generateMetadata = async () => metadataOf(TEXTS[await getLocale()].tree.title);

export default FamilyTreePage;
