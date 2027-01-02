# 0063. Yearly figures are counted when something happens

- **Date:** 2 January 2027
- **Decided by:** session, step 5.7
- **Status:** accepted

## Situation

The roadmap asks us to publish every year what we have hidden, answered and removed. The law asks this only of
larger sites (Digital Services Act, Art. 15 and 24). We do it because people give us pictures of their families,
and should see how we deal with them. What we would count does not stay, though: reports and reasons are deleted a
year after they end, and with a profile goes everything about its items.

## Decision

- **We count at the moment when it happens**, in the same transaction, in a table with a year, a name and a number.
  So nothing that is deleted later changes a figure, and we need not keep anything about a person in order to count
  it.
- **The names are a list in `packages/domain`** and stay as they are, because the years are compared: reports by
  kind, answers by outcome and by how long they took, objections and how many changed the answer, what was taken
  down and why, removals, seals, and suspended accounts.
- **How long an answer took is counted in four steps** (a day, a week, a month, longer) and not as an average. One
  report that lay for a year would hide behind an average.
- **The figures of a year can be read when it is over.** The database itself keeps the running year back. In a
  small archive the number of today minus the number of yesterday says what happened to one person.
- **They stand on a page that also says how we work**, "Как пазим архива", and at an address for other programs.

## Rejected

- **Counting once a year in the tables.** By January the traces of everybody who has left us are gone, and a figure
  would say less than what was true.
- **Hiding small numbers.** "1" on a page for a whole year tells nobody about whom it is, and "fewer than 5" looks
  as if we had something to hide.
- **Who of us has decided how often.** It would turn a service into a competition.

## Consequences

- The first figures appear in January 2028.
- A kind of report or an outcome that comes later needs a name of its own in the list, and words for it in both
  languages. Without them it does not compile.
- What happened before this step is not counted. The archive is not open to the public yet, so nothing is missing.
