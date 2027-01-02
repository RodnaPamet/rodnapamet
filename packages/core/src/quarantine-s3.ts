import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  type ListMultipartUploadsCommandOutput,
  ListPartsCommand,
  paginateListObjectsV2,
  PutObjectCommand,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { checkedFolder, checkedKey, checkedType } from './files.ts';
import { ADDRESS_MINUTES, INCOMING, type Quarantine, type Upload } from './quarantine.ts';
import { dialectOf } from './s3-dialect.ts';
import { contentIn, s3Client, unlessGone, type S3Options } from './s3.ts';

/**
 * The quarantine in any storage that speaks the language of Amazon S3. It uses only what Google's storage
 * knows as well: ADR 0037.
 */
export function s3Quarantine(options: S3Options): Quarantine {
  const client = s3Client(options);
  const handIn = s3Client(options, dialectOf(options.endpoint));
  const at = (key: string) => ({ Bucket: options.bucket, Key: checkedKey(key) });
  const of = ({ key, id }: Upload) => ({ ...at(key), UploadId: id });
  const all = { Bucket: options.bucket, Prefix: checkedFolder(INCOMING) };

  return {
    begin: async (key, type) => {
      const { UploadId } = await client.send(
        new CreateMultipartUploadCommand({ ...at(key), ContentType: checkedType(type) }),
      );
      return told(UploadId);
    },
    address: (upload, { number, size }) =>
      getSignedUrl(
        client,
        new UploadPartCommand({ ...of(upload), PartNumber: number, ContentLength: size }),
        // The length is part of the signature, so nobody can send more than they have asked for.
        { expiresIn: ADDRESS_MINUTES * 60, signableHeaders: new Set(['content-length']) },
      ),
    parts: (upload) =>
      unlessGone(async () => {
        // A file has at most 63 parts, and a storage tells a thousand of them at once.
        const { Parts = [] } = await client.send(new ListPartsCommand(of(upload)));
        return Parts.map(({ PartNumber, Size, ETag }) => ({
          number: told(PartNumber),
          size: told(Size),
          tag: told(ETag),
        }));
      }),
    finish: async (upload, parts) => {
      const Parts = parts.map(({ number, tag }) => ({ PartNumber: number, ETag: tag }));
      await unlessGone(() =>
        client.send(
          new CompleteMultipartUploadCommand({ ...of(upload), MultipartUpload: { Parts } }),
        ),
      );
    },
    giveUp: async (upload) => {
      await unlessGone(() => client.send(new AbortMultipartUploadCommand(of(upload))));
    },
    put: async (key, { path, type }) => {
      const kept = { ContentType: checkedType(type), ...(await contentIn(path)) };
      await handIn.send(new PutObjectCommand({ ...at(key), ...kept }));
    },
    size: (key) =>
      unlessGone(async () =>
        told((await client.send(new HeadObjectCommand(at(key)))).ContentLength),
      ),
    read: (key) =>
      unlessGone(async () => {
        const { Body } = await client.send(new GetObjectCommand(at(key)));
        return told(Body).transformToWebStream();
      }),
    remove: async (key) => {
      await unlessGone(() => client.send(new DeleteObjectCommand(at(key))));
    },
    unfinished: async function* () {
      let after: { KeyMarker?: string; UploadIdMarker?: string } | undefined = {};
      while (after) {
        const page: ListMultipartUploadsCommandOutput = await client.send(
          new ListMultipartUploadsCommand({ ...all, ...after }),
        );
        for (const { Key, UploadId, Initiated } of page.Uploads ?? []) {
          yield { key: told(Key), id: told(UploadId), since: told(Initiated) };
        }
        after = page.IsTruncated
          ? { KeyMarker: told(page.NextKeyMarker), UploadIdMarker: told(page.NextUploadIdMarker) }
          : undefined;
      }
    },
    finished: async function* () {
      for await (const { Contents = [] } of paginateListObjectsV2({ client }, all)) {
        for (const { Key, LastModified } of Contents) {
          yield { key: told(Key), since: told(LastModified) };
        }
      }
    },
  };
}

/** What every storage tells, although the types of Amazon's library do not promise it. */
function told<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('The storage sent half an answer.');
  return value;
}
