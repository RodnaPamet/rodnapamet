# Four images, built from the root of the repository. "site" answers visitors. "worker" delivers events
# and sets up the database. "scanner" looks for harmful files. "copier" brings a copy of everything to
# another company. docs/deploy.md explains them, and deploy/try.sh tries them.

FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS base
WORKDIR /srv

# Everything in the lock file. Docker keeps it until that file changes.
FROM base AS packages
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

FROM packages AS built
COPY . .
RUN pnpm install --offline --frozen-lockfile
# Public addresses that become part of the pages: docs/settings.md. Without one the pages take today's.
ARG SITE_URL NEXT_PUBLIC_MEDIA_URL NEXT_PUBLIC_UPLOADS_URL NEXT_PUBLIC_DOWNLOADS_URL
RUN pnpm build

# The worker runs its TypeScript as it is, so it needs the workspaces, but no tools for development.
FROM packages AS runnable
RUN rm -r node_modules
COPY tsconfig.base.json ./
COPY apps/worker apps/worker
COPY packages packages
RUN pnpm install --offline --frozen-lockfile --prod --filter "@rodnapamet/worker..."
# Prisma fetches its program for migrations when it is first needed. A server must not do that.
RUN packages/db/node_modules/.bin/prisma version

# The program that writes down recordings, and the model that it listens with: docs/adr/0057. Each
# address holds the version, and a file that is not the one we tried is refused.
FROM base AS speech
WORKDIR /speech
ADD --checksum=sha256:cfcec5d93bf52bd3d4653fe766a6cf6018ca2986563a4245617b9353c1eb1327 \
  https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.4/sherpa-onnx-v2.0.4-linux-x64-shared-no-tts.tar.bz2 \
  /program.tar.bz2
RUN apt-get update && apt-get install --yes --no-install-recommends bzip2
RUN tar --extract --file=/program.tar.bz2 --strip-components=1 --no-same-owner --wildcards \
  '*/bin/sherpa-onnx-vad-with-offline-asr' '*/lib/libonnxruntime.so'
ARG VOICES=https://huggingface.co/csukuangfj/vad/resolve/fba88cd2e921609e7675c3aaf51e0b9b295da4bc
ARG MODEL=https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/1b9656b62082e659d631466eedad15e7fa75b2e0
ADD --chmod=644 --checksum=sha256:6b99cbfd39246b6706f98ec13c7c50c6b299181f2474fa05cbc8046acc274396 \
  $VOICES/silero_vad_v5.onnx silero_vad.onnx
ADD --chmod=644 --checksum=sha256:0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5 $MODEL/decoder.int8.onnx ./
ADD --chmod=644 --checksum=sha256:cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98 $MODEL/joiner.int8.onnx ./
ADD --chmod=644 --checksum=sha256:d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d $MODEL/tokens.txt ./
ADD --chmod=644 --checksum=sha256:75746d7d8c3c386eb12e4a853f97bc821c577f2635aba078777ed3466c5dfd2f $MODEL/encoder.int8.onnx ./

FROM base AS worker
# They open what members send: pictures of iPhones, sound, and books with the letters that a book may have left out.
# The last ones read what is written on a page.
# The worker locks them in: docs/adr/0039.
RUN apt-get update \
  && apt-get install --yes --no-install-recommends \
    ffmpeg libheif-examples libheif-plugin-libde265 poppler-utils fonts-liberation \
    tesseract-ocr tesseract-ocr-bul \
  && rm -r /var/lib/apt/lists/*
COPY --from=speech /speech /usr/local/lib/speech
ENV SPEECH_PROGRAM=/usr/local/lib/speech
COPY --from=runnable /srv ./
USER node
ENV NODE_ENV=production
CMD ["node", "apps/worker/src/main.ts"]
ARG VERSION
ENV VERSION=$VERSION

FROM base AS site
COPY --from=built /srv/apps/web/.next/standalone ./
# Pictures in the sizes that visitors asked for. Nothing else here can be changed by the site.
RUN install --directory --owner=node apps/web/.next/cache
USER node
# Without this HOSTNAME is the name of the container, and Next would answer only under that one.
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
ARG VERSION
ENV VERSION=$VERSION

FROM rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134 AS rclone

# pg_dump has to know the database that it copies, so this is the one that the site has. docs/adr/0081.
FROM postgres:18-trixie@sha256:6ffe8a1f493d046f17c6ba72238347d9b9c63bf90d1dd385ecee394942eaf8bc AS copier
WORKDIR /srv
COPY --from=base /usr/local/bin/node /usr/local/bin/
COPY --from=rclone /usr/local/bin/rclone /usr/local/bin/
# Whom it may believe that they are who they say. The image above knows nobody.
COPY --from=rclone /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=runnable /srv ./
USER postgres
ENV NODE_ENV=production
ENTRYPOINT []
CMD ["node", "apps/worker/src/copier.ts"]
ARG VERSION
ENV VERSION=$VERSION

# ClamAV as it is published, with our limits, and with a start that ends if it can not learn anything.
FROM clamav/clamav:1.5_base@sha256:ee425afd8686954aa1cb6588d92d38ede7b26323e8a1c16b4a9fa1d05032463a AS scanner
COPY deploy/scanner/clamd.conf /etc/clamav/clamd.conf
COPY --chmod=755 deploy/scanner/start.sh /usr/local/bin/start-scanner
USER clamav
ENTRYPOINT ["start-scanner"]
