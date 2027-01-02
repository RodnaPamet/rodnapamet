import { showPage } from '@rodnapamet/contracts';

/** People are recognised in the first picture of an item. */
export const FIRST_PICTURE = showPage.path.replace('{number}', '1').replace('{name}', 'medium');
