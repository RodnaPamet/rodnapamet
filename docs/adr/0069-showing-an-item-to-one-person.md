# 0069. Showing an item to one person before everybody sees it

- **Date:** 2 January 2027
- **Decided by:** session, step 5.10
- **Status:** accepted

## Situation

The old plan of the site has "send a link to a registered member, so that they can look at the record". Somebody
who has described the photograph of an aunt wants to ask a cousin whether the names are right, before everybody
sees them. Such a link goes through chats and letters, where others can copy it. It has to stop working the moment
it is taken back, and what it shows must obey the same rules as the site. Step 5.10 also asks how often an item is
looked at, without following people.

## Decision

- **A link belongs to whoever opens it first.** They need a profile, and from then on it works for nobody else. A
  copy of it in a chat is worth nothing. Whoever comes second, whoever makes an address up, and whoever comes after
  the end or after it was taken back hear the same: there is nothing here.
- **The contributor sees the name of whoever has opened it, and the page says so before it is opened.** Otherwise a
  contributor could not tell that the wrong person has it.
- **We keep only a hash of the address.** The address is shown once, when it is made, and its secret stands behind
  the "#", so it reaches no log and no other site. Ten links for one item at most. One that nobody has opened ends
  after fourteen days.
- **Only an item that is on its way to everybody can be shown.** It has a title and is a draft, waiting to be
  looked at, or being looked at. Once it is public the link only leads to its page. An item that our team has sent
  back or hidden, or in which somebody has changed their mind, is shown to nobody: a private link is no way around
  a review.
- **The link shows what everybody would see.** The same functions of the database and the same code redact it:
  names of living people, covered faces, muted moments. A file is left out while its copies still hold what its
  contributor has covered. The functions show more than to everybody only to a transaction that has named the link,
  and only if the viewer of this transaction has opened it.
- **Every request asks anew.** Nothing of it is kept in a cache. The only thing that outlives a link is the address
  of a file in the storage, and that works for a minute instead of five.
- **Visits are a number for each item.** It goes up when the page has been open for a few seconds. We do not keep
  when, by whom or from where, and the contributor's own visits do not count as long as they are signed in.
  Somebody who loads the page ten times counts ten times: to know better, we would have to recognise them. Only the
  contributor sees the number.

## Rejected

- **A link that works for anybody who has it.** It would publish an item without a review, with the pictures of
  living people in it.
- **Naming the member by their e-mail address when a link is made.** That would tell whoever makes one which
  addresses have a profile here.
- **Counting visitors instead of visits, with a cookie or the address of the computer.** It would be more exact,
  and it would follow people.

## Consequences

- Somebody who has opened a link can still photograph their screen. The page where a link is made says that it is
  only for a person whom one trusts.
- A recording that is playing when the link is taken back goes on for as much as the browser has already loaded.
- When a member has given links stands in the copy of their data, not to whom. A link goes with the profile of either of
  the two.
