# Bringing the accounts of the old site over

For whoever looks after the server. Why it works like this: [ADR 0023](../adr/0023-old-accounts.md).

The file holds the addresses and the password hashes of real people. It never goes into the repository, an
e-mail or a chat, and it is deleted at the end.

1. In phpMyAdmin of the old site open the table `users`, choose "Export" and the format JSON. Save the file
   on an encrypted disk.
2. Rehearse: `pnpm worker old-accounts <file>`. It writes no account and no letter, and says how many of each
   kind there are. In a container without the file: put `/dev/stdin` in the place of `<file>` and send the
   file in (`docker run -i … < users.json`).
3. Look at the numbers it lists, in the table on the old site:
   - _have the address of another old account_ and _have the address of a member of this site_: these are
     joined. Nothing has to be done.
   - _have no address that works_: is there a slip in the address that its owner can clear up? Correct it
     there and export again, and only if the owner has told you so.
   - _may still go back to another member_: they come if you run the import again in a week.
4. Run the rehearsal a second time. It has to say the same.
5. Write: the same command with `--write` at the end. If it stops with a mistake, start it again: what is
   done stays done.
6. Run it once more without `--write`. Now nobody "becomes a member" any more, and everybody who came is
   under "came with an earlier import".
7. Delete the file, also from the folder for downloads and from the bin.

Nobody hears of the import from us. Whoever comes signs in with the address and the password of the old site.
If the password does not work, "Забравена тайна дума" sends them a letter.

**On the day of the change** close registration on the old site first, then go through all steps once more
with a new export. People who left this site in between stay away.
