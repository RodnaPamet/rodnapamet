import type { Rule } from '../rule.ts';
import { provenance } from './provenance.ts';
import { secrets } from './secrets.ts';
import { skippedTests } from './skipped-tests.ts';
import { suppressions } from './suppressions.ts';
import { translations } from './translations.ts';
import { visibleText } from './visible-text.ts';
import { workflows } from './workflows.ts';

export const RULES: readonly Rule[] = [
  suppressions,
  translations,
  visibleText,
  secrets,
  provenance,
  skippedTests,
  workflows,
];
