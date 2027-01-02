# 0017. Who leaves is deleted after 14 days, and a list outside the database remembers it

- **Date:** 2026-12-22
- **Decided by:** session, step 3.6
- **Status:** accepted

## Situation

Members can ask us to delete everything we know about them (Article 17 of the GDPR), and we have to do it
within a month. A deletion can not be taken back. Somebody may ask in anger, and it may also be a thief with
the open telephone of somebody else. Backups of the database will hold a member for some weeks after the
deletion, and one of them may have to come back.

## Decision

- **A member asks on "Данните ми", soon after signing in, and the account goes 14 days later.** Until then it
  works as before. We tell every address and telephone that the account has. One press on the same page keeps
  it, and for that no fresh sign-in is needed. A new password chosen by letter keeps it too, and so does the end
  of a recovery: somebody else may have asked.
- **Nobody is deleted while our team looks at who an account belongs to.** The thief may have asked for it,
  and an account that is gone can be given back to nobody.
- **One function deletes a member everywhere**, in one transaction. `personal-data.ts` says for each table
  what becomes of its rows, and does not compile without an answer. A test plants a row in every table,
  deletes the member and looks for them in every column of the database.
- **The records of consents stay, for five years after each has ended.** Leaving ends all of them. They hold
  an id that leads nowhere any more, the words agreed to, and when. They are our proof that we were allowed
  to do what we did, and five years is how long somebody can take us to court for most things (Article 110 of
  the Law on Obligations and Contracts).
- **A list of who has left lies beside the files**, not in the database: for each member who has gone, and
  each consent that has ended, one small file with an id and a time. After an older copy of the database has
  come back, `pnpm worker forget-again` goes through the list and deletes and ends the same again. The
  procedure is in [restore.md](../procedures/restore.md).

## Other options

- **Delete at once.** It is simpler, and the thief from above would be the last to use the account.
- **Hide the account and delete it by hand later.** Then somebody has to remember it.
- **Replace the name by "deleted member" and keep the row.** What somebody has brought to the archive needs an
  answer like that, and has one in [ADR 0071](0071-what-stays-of-whoever-leaves.md). An account alone does not.
- **Encrypt what belongs to one person with a key of their own, and delete only the key.** Section 3.6 of the
  roadmap asks for this wherever a history keeps values about people. Today no history does: `audit_log`
  holds ids and reasons only. The key comes with the first table that needs it, which is the history of the
  trees (8.x).
- **The list in a second database.** One more thing to run, and it would be saved and restored in the same
  way as the first.

## Consequences

- The list has to survive what the database does not. So the bucket of the files is not restored to an older
  state together with the database, and backups of the bucket are made apart from it.
- The worker writes the entry a moment after the deletion. If the database is lost in that moment, the entry is
  missing, and only then somebody could come back. The worker tries again until it is written.
- A mistake in deleting is final. Before the 14 days are over the member hears of it, and nobody else can help.
- Whoever comes back after that is somebody new to us, also with the same address.
- The list grows forever, by at most about 100 bytes for each entry. An id in it says nothing without the
  database. It stays as long as old accounts may be brought over (3.8), and longer than the oldest backup.
- **Step 3.8** gives accounts from the old site ids that are calculated from the old ones. Then a second
  import meets the list, and does not bring back who has left in between.
- **Open:** a lawyer confirms the five years.
