# Two images, built from the root of the repository. "site" answers visitors. "worker" delivers events
# and sets up the database. docs/deploy.md explains them, and deploy/try.sh tries them together.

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

FROM base AS worker
# They open what members send: pictures of iPhones, sound, and books with the letters that a book may have left out.
# The last ones read what is written on a page.
# The worker locks them in: docs/adr/0039.
RUN apt-get update \
  && apt-get install --yes --no-install-recommends \
    ffmpeg libheif-examples libheif-plugin-libde265 poppler-utils fonts-liberation \
    tesseract-ocr tesseract-ocr-bul \
  && rm -r /var/lib/apt/lists/*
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
