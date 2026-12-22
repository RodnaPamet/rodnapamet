# 0010. Each finished page names its own scripts

- **Date:** 2026-12-22
- **Decided by:** session for step 2.5
- **Status:** accepted

## Situation

People will soon write stories, names and comments that others read. If one of our pages ever fails to write
such a text safely, it becomes a script in the reader's browser. A content policy is the second lock: the
browser runs only what the page names. Our framework makes this hard. It writes 11 to 16 scripts of its own
into every page, with different content in each.

A random word per visit (a nonce) is the usual answer. But then no page can be made ahead and kept: every
visit would build it again. The public pages are the ones that most people read, on slow connections too.

## Decision

- **A page that is made ahead gets the hashes of its own scripts.** `apps/web/cache-handler.ts` stands where
  Next takes a finished page from its store, and adds the list as a header, 600 to 900 bytes long.
- **Two policies instead of one.** The settings of Next give every page the general rules
  (`src/http/site-headers.ts`): nothing from other servers except our photographs, no frames, no forms that
  lead elsewhere. They have to leave scripts in the page open, because they can not know them. The second one
  closes that. A browser obeys both.
- **Pages for people who have signed in are the same for everybody,** so they are made ahead and get their
  hashes like the others (changed in step 3.1; the first plan was a nonce per request). What is personal is
  not in them: the browser asks our API for it, with the cookie of its reader. So no store on the way can
  ever keep or mix up somebody's data, and there is one kind of policy to check instead of two.
- **"Not found" is a page like the others.** The one that Next offers arrives empty and is filled in by
  scripts. Ours lies at `/missing`, is made ahead, and the same store gives it the status 404. `proxy.ts` knows
  every address of the site and sends everything else there.
- **Styles come from files.** Attributes for style in the page stay allowed: they can not load or run
  anything, and Next writes them on pictures.
- **Nothing measures visitors.** No such tool has been chosen. The general rules would block one that somebody
  adds, so it can not come without a change here, a window that asks first, and a line on the page about
  personal data.

## Other options

- _Build every page for each visit, with a nonce._ The roadmap names this as the way out if hashes fail. They
  do not.
- _`'unsafe-inline'` alone._ It allows exactly the attack that a policy is for.
- _Next's own hashes for script files (`experimental.sri`)._ It covers files, not the scripts in the page.
- _Write the hashes into the page as a `<meta>` element._ The page would have to be changed after it was made,
  and such an element can not forbid frames.

## Consequences

- `cache-handler.ts` builds on a class inside Next that has no promise to stay as it is. The version is
  pinned (ADR 0002), and the browser tests plant scripts in every type of page, so a new version that breaks
  this is noticed before it is merged.
- A page that is made for each visit would have only the general rules. The same test fails for such a page,
  so whoever needs one has to bring a nonce with it.
- The address of the photographs becomes part of the rules when the site is built, not when it starts.
- Our pages tell shared caches that they may keep them for a year. If a CDN ever stands in front of the site,
  every new version has to empty it.
- The pages of phase 4, more than 5,000 of them, will be made on the first visit and then kept. The answer to
  that first visit may not come from the store, and would then lack its hashes. Step 4.4 looks at this and
  has a test for it.
