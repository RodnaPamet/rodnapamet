import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { checkedKey } from './files.ts';
import type { Links } from './links.ts';
import { s3Client, type S3Options } from './s3.ts';

/** Links into any storage that speaks the language of Amazon S3. It is not asked for them: a link is only signed. */
export function s3Links(options: S3Options): Links {
  const client = s3Client(options);
  return {
    to: (key, { seconds, asDownload }) =>
      getSignedUrl(
        client,
        new GetObjectCommand({
          ...{ Bucket: options.bucket, Key: checkedKey(key) },
          // Nobody between us and the visitor keeps it. How long their own browser may, we have said already.
          ResponseCacheControl: `private, max-age=${seconds}`,
          ...(asDownload && { ResponseContentDisposition: 'attachment' }),
        }),
        { expiresIn: seconds },
      ),
  };
}
