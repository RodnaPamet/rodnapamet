import { listFigures } from '@rodnapamet/core/figures';
import { openedDatabase } from './database.ts';

export const figuresOfYears = () => listFigures(openedDatabase());
