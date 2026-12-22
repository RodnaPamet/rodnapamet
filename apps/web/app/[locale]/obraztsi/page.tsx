import { getLocale } from 'next-intl/server';
import { Gallery } from '../../../src/patterns/Gallery.tsx';
import { metadataOf } from '../../../src/patterns/Sample.tsx';
import { TEXTS } from '../../../src/patterns/texts.ts';

export const generateMetadata = async () => metadataOf(TEXTS[await getLocale()].title);

export default Gallery;
