import { getLocale } from 'next-intl/server';
import { ArchiveItem } from '../../../../src/patterns/ArchiveItem.tsx';
import { metadataOf } from '../../../../src/patterns/Sample.tsx';
import { TEXTS } from '../../../../src/patterns/texts.ts';

export const generateMetadata = async () => metadataOf(TEXTS[await getLocale()].item.title);

export default ArchiveItem;
