# 0077. The real site at Google

- **Date:** 2 January 2027
- **Decided by:** session, step 6.1
- **Status:** accepted

## Situation

The test site has pages, a database, places for files and a worker ([ADR
0076](0076-worker-and-files-at-google.md)). Google answers for it at an address of its own, and every merge
replaces it at once. The real site needs the name that people know, has to stay awake, and must not go dark because
one version is bad. Going back has to be one command.

## Decision

**One description for both.** `deploy/google` makes the real site when it is given an address, and the test site
without one. Everything that differs in size stands in one table in `main.tf`. So whatever is tried on the test
site is what the real one does, except for the front door, which only the real one has.

**A project for each.** Nobody who may change the test site can reach the real one, and its bill is its own. What a
project holds stays what it is: `up.sh` refuses to turn one into the other.

**A front door stands before the site:** Google's load balancer, which has the address and the certificate. It
sends whoever leaves out the "www." or comes unencrypted to the right place, and refuses encryption older than TLS
1.2. The site itself answers only to it. The certificate is made before the name leads there, so that nobody meets
a warning on the day of the change.

**Scripts, styles, fonts and the pictures of our own pages come from a bucket** behind the same door, which Google
keeps in many cities. Each version adds its files and takes none away. Whoever still reads a page of the version
before finds its files there, and while two versions are shown at once it does not matter which of them answers.
Nothing that a member has sent comes into this bucket.

**The front door says who asks.** It writes the address of the visitor into the header `x-caller` and overwrites
what a visitor may have written there. The setting `CALLER_HEADER` tells the site to count by that. Before, it took
the last address in `x-forwarded-for`. Behind this door that is the door's own, and all visitors would have shared
one limit.

**A new version is shown to a tenth of the visitors first.** `show.sh` starts it without visitors, gives it a tenth
of them, and asks the site again and again until the new version has answered five times. Then all see it, and
`smoke.sh` tries what matters: the version, a page with a script and a picture, the database. If anything fails,
all visitors see the earlier version again.

**The worker is never older than the site,** because a new site can write down something that an old worker does
not know. Going forward the worker is changed first, going back last.

**Going back is the same command with the word `before`.** It builds nothing and shows the earlier version to
everybody at once: whoever goes back is in a hurry. The tables stay, as they only grow (rule R17).

**Somebody decides what gets there.** The test site shows every merge. The real one changes when somebody presses a
button at GitHub, and the environment `production` can ask for a second person's word. It takes what the test site
shows, so nothing reaches it that was not there first. Google lets in only this one workflow, on `main`, in this
environment.

## Rejected

- _The name directly at Cloud Run, without a front door._ Google calls that way [a
  preview](https://docs.cloud.google.com/run/docs/mapping-custom-domains), does not recommend it for real sites, and
  has no store in many cities for it.
- _The front door of another company, such as Cloudflare._ It may cost less, but one more company would see every page
  that a member opens.
- _The bucket for what members bring, too._ Their files are shown with signed addresses that end after a while
  ([ADR 0037](0037-how-files-are-sent.md)). A store in many cities would keep a picture after it was removed.
- _A second complete site beside the first, and a switch between them._ It would cost twice as much while it stands
  there, and Cloud Run already keeps each version ready.
- _Going on by itself for an hour with a tenth of the visitors._ That needs numbers about errors, which come with
  step 6.2.
- _Every merge at once, as on the test site._ With real families in it somebody should have looked first.

## Consequences

- The real site costs about 390 dollars a month before anybody visits
  ([capacity.md](../capacity.md#what-the-real-site-costs)), so it is made only when its first rehearsal is near.
- Nobody has run this at Google yet. The commands are tried against a program that pretends to be Google, the
  description with OpenTofu's own tests, and `smoke.sh` against our real images. Hardening 6H does the rest: a
  version forward and back in less than 15 minutes.
- Files of old versions stay in the bucket for good. Each version adds at most nine megabytes.
- The pages are built for one address, so the real site gets images of its own from the same commit. The test site
  can not show a mistake that only the address makes.
- If a rule about who may issue certificates (CAA) is ever added to the name, it has to allow Google (`pki.goog`).
