# After an older copy of the database has come back

For whoever looks after the server. Google can take the database back to any minute of the last seven days, and the
copier brings a locked copy to a second company every day
([ADR 0081](../adr/0081-a-copy-with-a-second-company.md)). The commands for the way back come with the last part of
step 6.3. What stands here is what the code asks for already.

An older copy also brings back the members who have left us since it was made, and the consents that have
ended since. They must be gone again **before anybody can open the site**.

1. Keep visitors out with `deploy/google/show.sh <project> closed`, and let the worker sleep with
   `deploy/google/worker.sh <project> off`, or it writes to people who have left.
2. Bring the copy back. Leave the bucket with the files as it is, because the list of who has left is there,
   under `gone/`.
3. Bring the database up to date with the migrations, as before every new version of the site.
4. `pnpm worker forget-again`. It removes, deletes and ends everything on the list once more and says how much there
   was. It sends no letters. If it stops with a mistake, start it again: what is done stays done.
5. Run it a second time. Now it has to say 0 three times.
6. Start the worker with `worker.sh <project> on`, look at the site with its password, and let visitors in with
   `show.sh <project> open`. Letters that had just not been sent when the copy was made go out
   now, so a few people may get one twice.

**What this does not bring back.** Whoever asked to be deleted after the copy was made, and whose 14 days are
not over, has to ask again. The copy knows nothing of it, and neither does the list. The same is true for
everything else that somebody wrote or changed after the copy was made.
