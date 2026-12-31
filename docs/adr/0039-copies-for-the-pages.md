# 0039. Copies for the pages, made behind a lock

- **Date:** 31 December 2026
- **Decided by:** session, step 5.3
- **Status:** accepted

## Situation

A photograph from a telephone has 5 MB, and says in which garden it was taken. A scan can have 50 MB, a recording
500 MB. No page can show that, and no visitor should learn the garden. So the pages show copies that we make
ourselves. Whoever makes them has to open the files of strangers with programs that are large, written in C, and
known for holes: a picture can be made so that it takes over the program that opens it.

## Decision

- **A picture gets up to three copies**, whose longer sides are 480, 1200 and 2600 points: for lists, for a page,
  and to read what is written on it (`packages/domain/src/archive/copies.ts`). None is larger than the picture
  itself. They are WebP, upright, in the colours of every screen.
- **A recording gets one copy**: AAC with 96 kbit/s in an MP4 file whose table of contents comes first, so it
  begins at once and people can jump in it. Every browser and telephone of the last ten years plays it. We also
  write down how long it is and how loud it is from beginning to end, for the picture under the button.
- **Nothing that a file tells beside its picture or its sound comes along**: no place, no device, no name. The
  original keeps it, and no page shows an original.
- **The programs are `sharp`, `heif-convert` for pictures of iPhones, and `ffmpeg`.** Each runs as a program of its
  own for one file, and never inside the worker, who has the keys to the database and the storage.
- **On a server these programs are locked in**, by the kernel and with tools that are part of Debian
  (`packages/core/src/converters/run.ts`). They get no settings of ours. They cannot open a connection. They see
  the system, our code and one folder, and can write only there. Each may take 2 GB of memory, and three minutes
  for a picture or half an hour for a recording. The server refuses to convert anything if it cannot lock.
- **The lock is tried, not believed.** `node apps/worker/src/main.ts converters` starts a program that does what a
  hostile file would do: read the settings of the worker, write elsewhere, lay a link to another file, take all of
  the memory, reach the network. It has to fail with everything. `deploy/try.sh` asks for that in the image that
  goes to the server.
- **A file is `broken` only if our own samples can be converted at that moment.** Otherwise a missing program would
  make every file look broken, and we would throw all of them away.
- **What takes too much is `too_large`**: more than 400 million points, more than 12 hours, or more memory and time
  than a program gets. A picture says at its beginning how large it is, so nobody unpacks it to find out.
- **A film in the clothes of a recording is found here.** The first bytes of both can be the same.
- **Whoever deletes the row of a file need not think of its copies.** The database itself tells the worker
  (`archive_file.gone`), also when a whole profile goes.

## Rejected

- **A service that makes the copies**: photographs of families would go to one more company.
- **Converting inside the worker**, as most sites do: one hostile picture would then have the keys to everything.
- **A container of its own for the programs**: at Google the containers of one server share their network, so it
  would not close the way out. It can still be added in front of this lock.
- **bubblewrap, nsjail and the like**: they need rights that containers rightly do not have.
- **AVIF in place of WebP**: a fifth smaller, but it takes many times as long, and iPhones from before 2022
  cannot show it.
- **Sound in pieces of several qualities (HLS)**: worth it for films. An hour of speech is 43 MB, and a browser
  asks only for the part that it plays.

## Consequences

- The image of the worker is some 700 MB larger, most of it `ffmpeg` with everything that it can do.
- The lock needs Linux 5.13 or later and util-linux 2.41, as in Debian 13. On a developer's computer the same
  programs run without it, and nobody sends hostile files there.
- A file lies on the disk of the worker while it is checked and converted. At Google that disk is memory, so the
  worker needs some 2 GB beside its own.
- The lock does not keep a program from ending the worker, because both are the same user. The worker would begin
  again, and give up that file after its usual attempts.
- A picture of which the end is missing is refused. A recording of which the end is missing is kept as far as it
  goes: for a voice that nobody can record again that is better than nothing.
- The pages of a book become pictures in step 5.5. Until then a PDF is only checked.
