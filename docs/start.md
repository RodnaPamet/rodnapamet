# Starting from nothing

What a new computer needs before `pnpm check` works, and how long that takes.

## What has to be there

| Program          | What for                                                                        |
| ---------------- | ------------------------------------------------------------------------------- |
| Node 24          | Everything. `.nvmrc` names the version, and its `corepack` brings pnpm along    |
| PostgreSQL 16    | `pnpm db:start`. Only its programs are used; a server that runs is left alone   |
| Go 1.21 or newer | `pnpm files:start` builds the file storage with it, the first time              |
| git, curl, jq    | The checks compare with `origin/main`, and the scripts of the pipeline use `jq` |
| ffmpeg, libheif  | The worker converts recordings and pictures of iPhones with them                |
| Poppler          | The worker draws the pages of books with it                                     |
| Docker           | Only for `pnpm images:try` and for new approved images                          |

On Ubuntu:

```
sudo apt-get install ca-certificates curl git jq xz-utils postgresql-16 golang-go \
  ffmpeg libheif-examples libheif-plugin-libde265 poppler-utils fonts-liberation \
  tesseract-ocr tesseract-ocr-bul
```

On a Mac: `brew install git jq go postgresql@16 ffmpeg libheif poppler tesseract tesseract-lang`. Node comes from [nodejs.org](https://nodejs.org/en/download),
or from any program that reads `.nvmrc`. Then once `corepack enable`.

## From a copy to a finished check

```
git clone https://github.com/RodnaPamet/rodnapamet
cd rodnapamet
pnpm install
pnpm db:start
pnpm files:start
pnpm check
```

This is how long each line took on 24 December 2026 in an empty Ubuntu 24.04 with four processors, as a user
who is not root:

| Line               | Seconds |
| ------------------ | ------- |
| `git clone`        | 1       |
| `pnpm install`     | 21      |
| `pnpm db:start`    | 2       |
| `pnpm files:start` | 70      |
| `pnpm check`       | 349     |

So it is less than eight minutes from the copy to the finished check. `git clone` read from the same
computer there, so over the internet it takes a few seconds more. `pnpm files:start` takes a second from
the second time on.

`pnpm dev` then shows the site at http://localhost:3000. [settings.md](settings.md#on-your-own-computer) says
how to see its letters, and [ci.md](ci.md) what the checks look for.
