# 0036. How items of the archive are kept

- **Date:** 25 December 2026
- **Decided by:** session, step 5.1
- **Status:** accepted

## Situation

[ADR 0035](0035-what-an-item-of-the-archive-is.md) says what an item is and who may move it from one state to
another. The archive is planned for two million items, and one mistake in one query must not show a draft, or a
living person, to everybody.

## Decision

- **Three tables**: the item, the places it is about, and the people in it. Each row of all three names the
  contributor, so the rules of the database that say who may read a row look at that row alone. A key over both
  columns makes sure that a place or a person never names another contributor than its item.
- **For now members read only their own items.** What everybody may read comes with the pages of the archive (5.8),
  in a table of its own for the search.
- **The database knows the states too.** A trigger refuses every move that `canMove()` in `packages/domain` does
  not allow, and a test compares the two for every pair of states. Only a draft can be changed by its contributor.
  So what we have looked at is what is published.
- **`moveItem()` is the only place in our code that changes a state.** It asks for the state in the same statement
  that changes it, so of two people who decide at the same moment one gets "somebody was faster".
- **Who has decided the calendar of a date is written by the database**, and not by the request. It is whoever
  changed the date last.
- **A person whose name, years or status change is written anew, with a new number.** Whoever has confirmed that
  somebody died has confirmed what stood there then, not what stands there now. Only their place in the picture can
  change without that.
- **An item that is removed becomes empty.** The trigger clears its texts, and `moveItem()` deletes its places and
  people. The row stays with its state, so that the number is never used again and the files can be deleted after
  it.
- **Dates are kept three times**: in the words of the contributor, in the notation of libraries, and as the two days between which they lie. The use case computes the last from the second whenever the item is saved.

### When a member leaves

[ADR 0017](0017-leaving.md) left open what happens to published contributions. For now everything goes with the
profile: the items, their places and the people in them. That is what a member expects who has not been asked. Step
5.10 asks everybody who leaves whether some of it may stay without their name, and step 5.3 deletes the files of
items that are gone. Heirs get the items in the copy of the profile, with the people named in them.

## Consequences

- The privacy page says nothing about the archive yet, because nobody can bring anything yet. The step that opens
  the first form (5.4) has to add it.
- Whoever adds a state has to change `packages/domain` and the trigger together. The test names the pair that
  differs.
- The kind of an item can be changed while it is a draft. The files come later, and step 5.3 has to compare the
  two.
