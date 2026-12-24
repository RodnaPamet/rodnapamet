import type { OpenedMember } from '@rodnapamet/contracts';
import type { Role, SuspensionCause, SuspensionGround } from '@rodnapamet/domain';
import type { ActName } from '../audit.ts';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };

const TEXTS = { bg, en };

/** The words for what stands in the record and on an account. Members read the same in their copy. */
export function wordsOfRecord(language: OpenedMember['language']) {
  const { audit_log, role_grant, suspension } = TEXTS[language].copy.tables;
  return {
    actions: audit_log.words.action satisfies Readonly<Record<ActName, string>>,
    purposes: audit_log.words.purpose,
    roles: role_grant.words.role satisfies Readonly<Record<Role, string>>,
    grounds: suspension.words.ground satisfies Readonly<Record<SuspensionGround, string>>,
    causes: suspension.words.cause satisfies Readonly<Record<SuspensionCause, string>>,
  };
}
