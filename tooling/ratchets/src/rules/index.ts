import type { Rule } from '../rule.ts';
import { apiChanges } from './api-changes.ts';
import { declaredRoutes } from './declared-routes.ts';
import { destructiveMigrations } from './destructive-migrations.ts';
import { onlyRedact } from './only-redact.ts';
import { provenance } from './provenance.ts';
import { secrets } from './secrets.ts';
import { skippedTests } from './skipped-tests.ts';
import { suppressions } from './suppressions.ts';
import { translations } from './translations.ts';
import { unboundedLists } from './unbounded-lists.ts';
import { visibleText } from './visible-text.ts';
import { workflows } from './workflows.ts';

export const RULES: readonly Rule[] = [
  suppressions,
  declaredRoutes,
  onlyRedact,
  translations,
  visibleText,
  unboundedLists,
  secrets,
  provenance,
  skippedTests,
  destructiveMigrations,
  workflows,
  apiChanges,
];
