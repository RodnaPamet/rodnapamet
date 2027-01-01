# 0060. Anybody can report an item

- **Date:** 1 January 2027
- **Decided by:** session, step 5.7
- **Status:** accepted; the wording of the letters waits for our lawyer

## Situation

Whoever sees something in the archive can know more about it than its contributor and than us: that the girl in the
picture is alive, that the book belongs to a publisher, that the village is another one. The Digital Services Act
(Art. 16) asks for a way to tell us that is easy to find and needs no account. Rule 2 of our roadmap asks for more:
when somebody says that a person is alive, the record is hidden at once, before we have looked. Until now the page
of an item only led to our contact form.

## Decision

- **The form stands in the page of the item.** It asks what is wrong, in one of six answers and in the reader's own
  words, and whether they believe that what they write is true. No account is needed. The link to the contact form
  stays for browsers without JavaScript.
- **Name and address are not required.** Who leaves an address gets the receipt in a letter as well. We do not ask
  whether the address is theirs, so the letter repeats nothing of what was written, and no address gets more than
  five of them in a day.
- **Everybody gets a receipt at once**: a number, and a link that shows what has become of the report. The link is
  the only key, for us as well: whoever loses it and left no address sends another report.
- **"A person in it is alive" hides the item at once.** It goes to "hidden" and waits in our queue among what is
  not visible. A death that somebody else of us or of the members had confirmed for a person in this item counts as
  doubtful again, because a disputed death means living. All other reports change nothing until one of us has
  looked.
- **The contributor hears when something happens to their item**, not that somebody has written to us. When an item
  is hidden this way, the letter says that it happened by itself, that none of us has looked yet, and that they
  need do nothing. It never says who reported, also not that we do not know.
- **Only what everybody sees can be reported.** For everything else the answer is the same as for an item that does
  not exist. So the form tells nobody what is hidden.
- **Sending twice is one report.** The page chooses the number of its report. Whoever sends it again after a broken
  connection gets the same receipt, also when the item has been hidden by it meanwhile.
- **The form does a task for us before it sends**, as every form for people without an account does when there are
  many of them, and there is a limit for each address, for each item and for all together. Otherwise one person
  could hide the whole archive in an evening.
- **A report is kept as long as its item, and a year after the item was removed.** Names and addresses in it go
  when their owner deletes their account. Once we have answered, it goes a year after
  the answer ([ADR 0061](0061-our-answer-to-a-report.md)).

## Rejected

- **Confirming the address first**, as for requests about personal data ([ADR 0019](0019-data-requests.md)). There
  we send out somebody's data. Here we only say thank you, and a living person's picture would stay up until
  somebody has opened their letters.
- **Hiding an item for every kind of report.** Then anybody could take down whatever they do not like. A wrong "is
  alive" costs us the same work, but a right one protects somebody, and that is worth it.
- **Telling the contributor about every report.** Most of them lead to nothing, and each would read like an
  accusation.
- **An account for whoever reports.** Art. 16 forbids to make it hard, and the person in the picture is rarely a
  member.

## Consequences

- Somebody can hide items by lying, a few in an hour. They come back after one of us has looked. A second report
  hides an item again, also after we have found the first one unfounded, because the roadmap makes no exception
  (section 4, rule 2). If it happens often, we look for a way to slow down whoever does it.
- Our queue of hidden items has one more reason to grow. An item that nobody of us has looked at stays hidden,
  however long that takes.
