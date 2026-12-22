# 0015. One function decides who is seen, and it reads the whole tree

- **Date:** 2026-12-22
- **Decided by:** session, step 3.4
- **Status:** accepted

## Situation

Families will write down people who are alive and have never heard of us. Outside the tree nobody may notice
that such a person is there (rules 2 and 3 in section 4 of the roadmap). A tree gives people away in ways that
one record alone does not show: a link to nobody, a mother who appears because she has a daughter, a wedding.

## Decision

`redact()` and `redactTree()` in `packages/domain/src/visibility/` decide what somebody sees of a person. What
they decide, and what an attacker may try, is in [visibility.md](../visibility.md).

- **It is a pure function.** The caller reads the records and hands over the viewer, the day and the whole tree.
  Nothing is asked while it decides, so a test can invent hundreds of families and compare answers.
- **The answer is a type of its own.** Everything that begins with "Shown" comes from this function. Rule R6
  refuses code elsewhere that only claims to have it, also through `never` or under another name.
- **Only the deceased prove something about their parents.** Rule 2 says "a child born more than 95 years ago".
  We add: a child who counts as deceased as well. Otherwise the answer about the mother changes when a living
  daughter is added.
- **A doubt is stronger than any date.** Doubts are written elsewhere (a report, two trees that do not agree).
  The function asks only whether there is one.
- **"Said to be deceased" is a state of its own.** Relatives see it, and what the ones who say so have written.
  Nobody can open the words of others by calling a living relative dead.
- **No role changes anything.** Our team opens more in the console, with a reason (3.7), and not here.
- **A marriage is not an event in the life of one person.** It belongs to both, and is shown only with both.

## Other options

- **The rules in the database.** Row policies already keep strangers away from what is stored (ADR 0003), and
  they stay. But "a grandchild of hers has died" is a walk through the tree, and a mistake in it would be hard
  to find by a test.
- **A box that says "living person".** It is easier to draw and keeps the tree in one piece. It also tells how
  many children somebody has. The roadmap rules it out.
- **Let whoever enters a person tick "deceased".** One wrong tick would publish somebody who is alive.

## Consequences

- To show one person, the caller needs the relatives below them. For 50,000 people the function takes a little
  over half a second on our computer. Step 8.1 measures it and may keep the evidence beside each person.
- Families whose oldest records have neither a source nor a second member show less than they expect. The tree
  has to say why, and what would help (8.12).
- The floor of 100 percent that waited for "policies" in `packages/core` now holds for
  `packages/domain/src/access/`, because step 3.3 has put them there.
- What stays open is marked "Open" in visibility.md, each with the step that decides it.
