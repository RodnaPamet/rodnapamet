import { backUp } from '@rodnapamet/core/backup';
import { rcloneStore } from '@rodnapamet/core/backup/rclone';
import { systemClock } from '@rodnapamet/core/clock';
import { writeLog } from '@rodnapamet/core/log';
import { begin, endAfterMistakes } from '@rodnapamet/core/program';
import { copierSettings } from '@rodnapamet/core/settings';

/**
 * Brings a copy of everything to another company, and ends. It is a program of its own, because it may read all
 * and change nothing, while the worker may change much and knows nothing of that company.
 */
const settings = begin(copierSettings);
endAfterMistakes();
const store = await rcloneStore(settings);
await backUp({ databaseUrl: settings.databaseUrl, store, clock: systemClock, log: writeLog });
