# Bringing the recordings of the old site over

For whoever looks after the server. Why it works like this: [ADR
0074](../adr/0074-recordings-of-the-old-site.md).

The folder holds the voices, faces and names of real people. It never goes into the repository, an e-mail or a
chat. It lies on an encrypted disk, and it is deleted at the end.

1. Bring the [accounts](old-accounts.md) first. Without its account a recording stays behind.
2. In phpMyAdmin of the old site open the table `videos`, choose "Export" and the format JSON. Save the file as
   `videos.json` in an empty folder.
3. On the old server itself, in the folder with the recordings, run `sha256sum * > ../checksums.txt`. Made
   anywhere else, the list cannot tell whether a file was damaged on its way. If that server gives you no command
   line, its hosting company can make the list.
4. Copy the recordings and `checksums.txt` into the folder of `videos.json`, all side by side and under the names
   that they have there. Leave the originals where they are.
5. Rehearse: `pnpm worker old-recordings <folder>`. It writes nothing, and says how many recordings of each kind
   there are. In a container let it read the folder: `docker run -v <folder>:/old:ro … old-recordings /old`.
6. Look at each recording that it lists. It names them as the column `Guid` does:
   - _are of an account that has not come_: see what the import of the accounts said about it.
   - _are of a kind that we do not know_: play the file. If it is worth keeping, somebody has to change the
     import.
   - _are of somebody under 18_: a person of our team decides, together with whoever recorded it.
   - _have no file in this folder_ and _have another file than the list of checksums says_: copy the file again.
   - _have a file that is too large_: nobody can send more than that, and our programs are set up for it. It is
     for our team to decide.
   - _have no place that we are sure of_, _have no day_, _do not say who speaks_ and _have lost a text_: these
     come nevertheless, and their contributor adds what is missing.
7. Run the rehearsal a second time. It has to say the same, apart from what you have put right.
8. Show the numbers to whoever decides about the site. Go on only once they have agreed.
9. Write: the same command with `--write` at the end. It can take hours. If it stops with a mistake, start it
   again: what is done stays done.
10. Run it once more without `--write`, and again until no recording is left that our server still has to look
    at. Now none "become drafts" any more. If our server refused a file, the virus scanner or our programs could
    not do anything with it. Keep those files, and look at them one by one.
11. Keep the folder until the old server is switched off. Then delete it, also from the folder for downloads and
    from the bin.

Nobody hears of the import from us, and nobody but its contributor sees a recording afterwards. Each one waits
among "Моите записи" until they have said who speaks, and that this person agrees.

**On the day of the change** close the old site for new recordings first, then go through all steps once more
with a new export. Only what is new comes then.
