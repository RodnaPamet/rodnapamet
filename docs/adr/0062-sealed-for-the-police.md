# 0062. What may be evidence of a crime is sealed by one person

- **Date:** 1 January 2027
- **Decided by:** session, step 5.7
- **Status:** accepted; our lawyer reads the procedure, and Ivaylo names who answers for it

## Situation

Somebody can bring a picture that shows a crime against a person, or write a threat. The law obliges us to tell the
police promptly what we know (Digital Services Act, Art. 18). Until now one of us could only take such an item down
([ADR 0059](0059-one-takes-down-another-removes.md)). Then it waits for a second person, who has to look at it again, its contributor gets our reasons and
can remove it together with the evidence, and after the removal nothing is left for the police.

## Decision

- **One of us seals an item, and it is gone at once for everybody**, also for the rest of our team. It takes the
  way of a removed item, so it is at none of the addresses where something of it could be read. Waiting for a
  second person, as for other removals, could cost somebody their safety.
- **Nothing is lost by that.** In the same transaction everything that we know about the item and about whoever
  brought it goes into a table of its own, and the originals stay in the storage. That is why one person is enough:
  a mistake can be put right, if not by a press.
- **The site can write into that table and never read it.** Its role has no right to read what was seen and what is
  kept. Only the owner of the tables can, whose key no running program has. So nobody of our team can look at it
  out of curiosity, and nobody who breaks into the site can either.
- **A command on the server brings it out for the police**, into a new folder, and prints nothing of it.
- **The contributor is not told.** They see that the item is gone. A letter with reasons could warn the wrong
  person. Our lawyer says when and how we tell them later.
- **Our shared mailbox is told at once**, with the number and nothing else. Our record says who has sealed it.
- **It is kept for a year**, also when whoever brought it deletes their profile. Then the row goes, and its files
  with it. The owner can move the day if the police ask for that.
- **What was removed or sealed is also written down beside the files**, as the end of a profile is ([ADR 0020](0020-deceased.md)). If
  an older copy of the database comes back, `forget-again` removes and seals it again before anybody sees it.

## Rejected

- **A mark on the item, with the same tables and files.** Every query, page and program would have to ask for it,
  today and in every later step. One that forgets shows exactly what nobody should see.
- **Encrypting the evidence for one person.** It protects also against whoever looks after the server. But if the
  key is lost, so is the evidence. We look at it again when more than one person looks after the servers.
- **Sending it to the police from the site.** They have no address for it, and each case begins with a talk.
- **Programs that look for such pictures.** They compare with lists that only large platforms get. It comes back
  with the hardening of this phase (5H).

## Consequences

- An item that was sealed by mistake has to be brought again.
- The storage holds originals without a row in the table of files. Whoever cleans it must ask the table of seals
  first, as `removeGone()` does.
- The procedure needs people: somebody who answers for it, somebody who stands in for them, and somebody with the
  key of the owner.
