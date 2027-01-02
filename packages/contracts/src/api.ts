import * as accounts from './accounts.ts';
import * as archive from './archive.ts';
import * as consents from './consents.ts';
import { sendContactMessage } from './contact.ts';
import type { Contract } from './contract.ts';
import * as corrections from './corrections.ts';
import * as dataRequests from './data-requests.ts';
import { getHealth, getReadiness } from './health.ts';
import * as interviews from './interviews.ts';
import * as items from './items.ts';
import * as missingPlaces from './missing-places.ts';
import * as notifications from './notifications.ts';
import * as ownAccount from './own-account.ts';
import * as ownProfile from './own-profile.ts';
import * as passkeys from './passkeys.ts';
import * as places from './places.ts';
import * as published from './published.ts';
import * as recoveries from './recoveries.ts';
import * as requestDesk from './request-desk.ts';
import * as secondStep from './second-step.ts';
import * as sharedItems from './shared-items.ts';
import * as staff from './staff.ts';
import * as stewards from './stewards.ts';
import * as reportDesk from './report-desk.ts';
import * as reports from './reports.ts';
import * as reviews from './reviews.ts';
import * as deaths from './deaths.ts';
import * as figures from './figures.ts';
import * as recognitions from './recognitions.ts';
import * as seals from './seals.ts';
import * as search from './search.ts';
import * as takedowns from './takedowns.ts';
import * as texts from './texts.ts';

/** Every address of the API. One that is missing here has no documentation and fails the tests. */
export const API: readonly Contract[] = [
  getHealth,
  getReadiness,
  sendContactMessage,
  ...Object.values(accounts),
  ...Object.values(archive),
  ...Object.values(items),
  ...Object.values(interviews),
  ...Object.values(published),
  ...Object.values(texts),
  ...Object.values(consents),
  ...Object.values(dataRequests),
  ...Object.values(ownAccount),
  ...Object.values(ownProfile),
  ...Object.values(passkeys),
  ...Object.values(places),
  ...Object.values(corrections),
  ...Object.values(missingPlaces),
  ...Object.values(notifications),
  ...Object.values(recoveries),
  ...Object.values(reportDesk),
  ...Object.values(reports),
  ...Object.values(reviews),
  ...Object.values(deaths),
  ...Object.values(figures),
  ...Object.values(recognitions),
  ...Object.values(seals),
  ...Object.values(search),
  ...Object.values(takedowns),
  ...Object.values(requestDesk),
  ...Object.values(secondStep),
  ...Object.values(sharedItems),
  ...Object.values(staff),
  ...Object.values(stewards),
];
