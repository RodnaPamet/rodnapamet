import {
  answerProof,
  sendContactCode,
  sendIdentityCode,
  tellOfNewContact,
  tellOfNewPassword,
  tellOfNotice,
} from '@rodnapamet/core/accounts/letters';
import { tellOfRecovery, textOfRecovery } from '@rodnapamet/core/accounts/recovery-news';
import {
  sendPhoneCode,
  textContactCode,
  textOfNewContact,
  textOfNotice,
} from '@rodnapamet/core/accounts/texts';
import {
  checkFile,
  leaveOut,
  hearFile,
  readFileText,
  removeGone,
  settleItem,
} from '@rodnapamet/core/archive';
import type { Clock } from '@rodnapamet/core/clock';
import { sendSlip } from '@rodnapamet/core/consent/slip-message';
import { acknowledge, handOver } from '@rodnapamet/core/contact';
import {
  acknowledgeRequest,
  askToConfirm,
  bringAnswer,
  handOverRequest,
  tellOfMoreTime,
} from '@rodnapamet/core/data-requests/letters';
import type { Converters } from '@rodnapamet/core/converters';
import type { FileStore } from '@rodnapamet/core/files';
import { noteErased, noteRemoved, noteWithdrawn } from '@rodnapamet/core/gone';
import type { Post } from '@rodnapamet/core/mail';
import { tellOfNotifications } from '@rodnapamet/core/notifications';
import type { Quarantine } from '@rodnapamet/core/quarantine';
import {
  acknowledgeReport,
  handOverObjection,
  handOverReport,
  sendAnswer,
} from '@rodnapamet/core/reports/letters';
import { handOverSeal } from '@rodnapamet/core/reviews/letters';
import type { Scanner } from '@rodnapamet/core/scanner';
import { indexItem } from '@rodnapamet/core/search';
import type { Sms } from '@rodnapamet/core/sms';
import type { Database, DeliveredEvent, EventName } from '@rodnapamet/db';
import type { Duty } from './watch.ts';

/** Somebody who wants to know when certain things have happened, and does something about them. */
export interface Consumer {
  /** Never changes, because work that waits in the database is kept under this name. */
  readonly name: string;
  readonly events: readonly EventName[];
  /** Says how long an event may wait, and which alarm rings when it waits for longer. */
  readonly duty: Duty;
  /** It may need half an hour, for example with a book. One hand of the worker never takes such a task. */
  readonly isSlow?: true;
  /** It needs a gigabyte of memory. Only one hand of the worker takes such tasks, so it never does two at once. */
  readonly isHeavy?: true;
  /**
   * May run more than once for one event, for example when a server dies right after the work is done.
   * Twice must leave the same as once: tests/consumers.test.ts tries it for every consumer.
   */
  readonly handle: (event: DeliveredEvent, context: Context) => Promise<void>;
}

export interface Tools {
  readonly files: FileStore;
  /** Where files of members arrive. Without it nobody can send any. */
  readonly quarantine: Quarantine | undefined;
  /** Finds harmful files among them. The settings demand one as soon as files can arrive. */
  readonly scanner: Scanner | undefined;
  /** Makes what the pages show in place of them. */
  readonly converters: Converters;
  readonly post: Post;
  readonly sms: Sms;
  readonly clock: Clock;
  /** The mailbox that the team reads. */
  readonly teamMailbox: string;
  /** Signs the links in letters and makes the codes in letters and text messages. The site knows it too. */
  readonly linkSecret: string;
  /** The address of the site, without a slash at the end. */
  readonly siteUrl: string;
}

export interface Context extends Tools {
  /** The second one is for work that may only see what everybody sees. */
  readonly database: Pick<Database, 'withSystem' | 'withViewer'>;
  /** Fires when the work has to end: somebody else may have taken over, or the server goes down. */
  readonly signal: AbortSignal;
}

/** Everybody who wants events. A new one also needs an example in tests/consumers.test.ts. */
export const CONSUMERS: readonly Consumer[] = [
  {
    name: 'hand-over-contact-message',
    events: ['contact_message.sent'],
    duty: 'letters',
    handle: ({ about }, context) => handOver(about, context),
  },
  {
    // Only what the team has is acknowledged.
    name: 'acknowledge-contact-message',
    events: ['contact_message.handed_over'],
    duty: 'letters',
    handle: ({ about }, context) => acknowledge(about, context),
  },
  {
    name: 'answer-address-proof',
    events: ['address_proof.asked'],
    duty: 'letters',
    handle: ({ about }, context) => answerProof(about, context),
  },
  {
    name: 'tell-of-new-password',
    events: ['password.changed'],
    duty: 'letters',
    handle: ({ about }, context) => tellOfNewPassword(about, context),
  },
  {
    name: 'send-phone-code',
    events: ['phone_code.asked'],
    duty: 'letters',
    handle: ({ about }, context) => sendPhoneCode(about, context),
  },
  {
    name: 'send-identity-code',
    events: ['identity_code.asked'],
    duty: 'letters',
    handle: ({ about }, context) => sendIdentityCode(about, context),
  },
  // A letter and a text message each, so that one still arrives when the other cannot be sent.
  {
    name: 'send-contact-code',
    events: ['contact_code.asked'],
    duty: 'letters',
    handle: ({ about }, context) => sendContactCode(about, context),
  },
  {
    name: 'text-contact-code',
    events: ['contact_code.asked'],
    duty: 'letters',
    handle: ({ about }, context) => textContactCode(about, context),
  },
  {
    name: 'tell-of-new-contact',
    events: ['contact.changed'],
    duty: 'letters',
    handle: ({ about }, context) => tellOfNewContact(about, context),
  },
  {
    name: 'text-of-new-contact',
    events: ['contact.changed'],
    duty: 'letters',
    handle: ({ about }, context) => textOfNewContact(about, context),
  },
  {
    name: 'tell-of-second-step',
    events: ['account_notice.added'],
    duty: 'letters',
    handle: ({ about }, context) => tellOfNotice(about, context),
  },
  {
    name: 'text-of-second-step',
    events: ['account_notice.added'],
    duty: 'letters',
    handle: ({ about }, context) => textOfNotice(about, context),
  },
  {
    name: 'tell-of-recovery',
    events: ['recovery_notice.added'],
    duty: 'letters',
    handle: ({ about }, context) => tellOfRecovery(about, context),
  },
  {
    name: 'text-of-recovery',
    events: ['recovery_notice.added'],
    duty: 'letters',
    handle: ({ about }, context) => textOfRecovery(about, context),
  },
  {
    name: 'letter-of-notifications',
    events: ['notifications.gathered'],
    // It tells of what has been on the page for a while already.
    duty: 'rest',
    handle: ({ about }, context) => tellOfNotifications(about, context),
  },
  {
    name: 'send-consent-slip',
    events: ['consent_slip.made'],
    duty: 'letters',
    handle: ({ about }, context) => sendSlip(about, context),
  },
  {
    name: 'note-erased-member',
    events: ['member.erased'],
    duty: 'rest',
    handle: ({ about, data }, context) => noteErased(about, data, context),
  },
  {
    name: 'note-ended-consent',
    events: ['consent.withdrawn'],
    duty: 'rest',
    handle: ({ about }, context) => noteWithdrawn(about, context),
  },
  {
    name: 'check-file',
    events: ['archive_file.arrived'],
    duty: 'uploads',
    isSlow: true,
    handle: async ({ about }, { quarantine, scanner, ...context }) => {
      if (!quarantine) throw new Error('There is no storage in which a file could have arrived.');
      if (!scanner) throw new Error('There is no scanner that could look at a file.');
      await checkFile(about, { ...context, quarantine, scanner });
    },
  },
  {
    name: 'hide-places',
    events: ['archive_file.hidden'],
    duty: 'uploads',
    isSlow: true,
    handle: ({ about }, context) => leaveOut(about, context),
  },
  {
    name: 'read-file',
    events: ['archive_file.to_read'],
    duty: 'texts',
    isSlow: true,
    handle: ({ about }, context) => readFileText(about, context),
  },
  {
    name: 'hear-file',
    events: ['archive_file.to_hear'],
    duty: 'texts',
    isSlow: true,
    isHeavy: true,
    handle: ({ about }, context) => hearFile(about, context),
  },
  {
    name: 'remove-file',
    events: ['archive_file.gone'],
    duty: 'rest',
    handle: ({ about }, context) => removeGone(about, context),
  },
  {
    name: 'note-removed-item',
    events: ['archive_item.removed'],
    duty: 'rest',
    handle: ({ about }, context) => noteRemoved(about, context),
  },
  {
    name: 'hand-over-seal',
    events: ['archive_item.sealed'],
    duty: 'letters',
    handle: ({ about }, context) => handOverSeal(about, context),
  },
  {
    name: 'index-item',
    events: ['archive_item.to_index'],
    duty: 'rest',
    handle: ({ about }, context) => indexItem(about, context),
  },
  {
    name: 'settle-item',
    events: ['archive_item.sent', 'archive_item.file_checked'],
    duty: 'uploads',
    handle: ({ about }, context) => settleItem(about, context),
  },
  {
    name: 'ask-to-confirm-data-request',
    events: ['data_request.sent'],
    duty: 'letters',
    handle: ({ about }, context) => askToConfirm(about, context),
  },
  {
    name: 'hand-over-data-request',
    events: ['data_request.confirmed'],
    duty: 'letters',
    handle: ({ about }, context) => handOverRequest(about, context),
  },
  {
    // Only what the team has is acknowledged.
    name: 'acknowledge-data-request',
    events: ['data_request.handed_over'],
    duty: 'letters',
    handle: ({ about }, context) => acknowledgeRequest(about, context),
  },
  {
    name: 'tell-of-more-time',
    events: ['data_request.extended'],
    duty: 'letters',
    handle: ({ about }, context) => tellOfMoreTime(about, context),
  },
  {
    name: 'bring-answer',
    events: ['data_request.closed'],
    duty: 'letters',
    handle: ({ about }, context) => bringAnswer(about, context),
  },
  {
    name: 'hand-over-report',
    events: ['report.sent'],
    duty: 'letters',
    handle: ({ about }, context) => handOverReport(about, context),
  },
  {
    // The receipt stands on the page already. The letter is for whoever wants to find it again.
    name: 'acknowledge-report',
    events: ['report.sent'],
    duty: 'letters',
    handle: ({ about }, context) => acknowledgeReport(about, context),
  },
  {
    name: 'send-answer-to-report',
    events: ['report.answered'],
    duty: 'letters',
    handle: ({ about }, context) => sendAnswer(about, context),
  },
  {
    name: 'hand-over-objection',
    events: ['report.objected'],
    duty: 'letters',
    handle: ({ about }, context) => handOverObjection(about, context),
  },
];
