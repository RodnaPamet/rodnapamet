import {
  FILE_FAULTS,
  FILE_STATES,
  FILE_TYPES,
  KEPT_NAMES,
  LARGEST_FILE,
  MOST_PAGES,
  MOST_PARTS_AT_ONCE,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract, wayToFile } from './contract.ts';

const largest = Math.max(...Object.values(LARGEST_FILE));

/** A file has fewer parts than this, whatever it is. */
const MOST_PARTS = 100;

const partNumber = () => z.int().min(1).max(MOST_PARTS);

const onItsWay = z.object({
  id: z.uuid(),
  state: z.enum(FILE_STATES),
  /** Why we could not take it. Only a refused file has one. */
  fault: z.enum(FILE_FAULTS).optional(),
  /** The numbers of the parts that we do not have yet. */
  missing: z.array(partNumber()).max(MOST_PARTS).readonly(),
});

/**
 * Whoever announces the same file again, also days later or from another browser, hears what is still
 * missing of it. The fields that can be wrong are "type", "size", "files" (the item has as many as it
 * can hold) and "allowance" (the member has no room for it). A file that another item of the member or
 * one that everybody can see has already is a "conflict", which names that item.
 */
export const announceFile = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/files',
  summary: 'Announces a file for a draft, or asks what is still missing of it',
  params: z.object({ id: z.uuid() }),
  body: z.object({
    type: z.enum(FILE_TYPES),
    size: z.int().min(1).max(largest),
    /** The SHA-256 of the SHA-256 of each part, in hexadecimal digits. */
    fingerprint: z.string().regex(/^[\da-f]{64}$/u),
  }),
  response: onItsWay,
});

/** The addresses work for an hour, and each one only for a part of exactly the right length. */
export const askForAddresses = defineContract({
  method: 'POST',
  path: '/api/v1/archive/files/{id}/addresses',
  summary: 'Gives the addresses in the storage to which some parts of a file are sent',
  params: z.object({ id: z.uuid() }),
  body: z.object({
    parts: z
      .array(partNumber())
      .min(1)
      .max(MOST_PARTS_AT_ONCE)
      .refine((numbers) => new Set(numbers).size === numbers.length),
  }),
  response: z.object({
    addresses: z
      .array(z.object({ number: partNumber(), address: z.url() }))
      .max(MOST_PARTS_AT_ONCE)
      .readonly(),
  }),
});

export const fileHasArrived = defineContract({
  method: 'POST',
  path: '/api/v1/archive/files/{id}/arrival',
  summary: 'Tells that all parts of a file were sent, and hears whether they arrived',
  params: z.object({ id: z.uuid() }),
  response: onItsWay,
});

/**
 * Leads whoever may see a file at this moment to where it lies, for a few minutes. A page names this address, and
 * the browser follows it to the storage. Only the member who has sent a file gets the original. Without a page it is
 * the first one of a book, and everything of any other file.
 */
export const showFile = defineContract({
  method: 'GET',
  path: '/api/v1/archive/files/{id}/views/{name}',
  summary: 'Leads to a picture or a recording, or to the original',
  params: z.object({ id: z.uuid(), name: z.enum(KEPT_NAMES) }),
  query: z.object({ page: z.coerce.number<string>().int().min(1).max(MOST_PAGES).optional() }),
  response: wayToFile,
  status: 307,
});

export const removeFile = defineContract({
  method: 'DELETE',
  path: '/api/v1/archive/files/{id}',
  summary: 'Takes a file out of a draft',
  params: z.object({ id: z.uuid() }),
  response: z.object({}),
});

export type AnnouncedFile = z.infer<(typeof announceFile)['body']>;
export type FileOnItsWay = z.infer<(typeof announceFile)['response']>;
export type PartAddresses = z.infer<(typeof askForAddresses)['response']>;
