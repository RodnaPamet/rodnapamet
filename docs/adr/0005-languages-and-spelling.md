# 0005. Two languages, each with its own address, in today's spelling

- **Date:** 2026-12-21
- **Decided by:** Ivaylo (the spelling), session for step 2.2 (the addresses)
- **Status:** accepted

## Situation

The first site is written in the Bulgarian spelling from before 1945, with mistakes. Descendants abroad
may read only English. Pages must stay cacheable (2.5) and easy to share.

## Decision

- **All texts use today's Bulgarian spelling**, on every page and in the apps. Only the logo keeps the old
  one, "Родна Паметь". A test refuses old spelling in `messages/bg.json`.
- **Every language has an address:** `/` in Bulgarian and `/en` in English. A visitor gets what the address
  says. The language of the browser is not consulted and no cookie is set.
- **`packages/domain/orthography` stays.** Names and documents from before 1945 come in the old spelling, and
  search must find them from today's (5.8 and 10.3).

## Other options

- _The old spelling with a switch to today's._ It was built first. Two spellings side by side confuse, and
  every new text would have to be written in the old one.
- _Choose by the language of the browser._ Friendly on a first visit. But a shared link then shows different
  pages to different people, and every page depends on the visitor, so it can not be cached.

## Consequences

Ponomar and Alegreya keep the old letters, because the archive shows old names and documents as they were
written.
