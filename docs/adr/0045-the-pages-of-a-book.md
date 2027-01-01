# 0045. The pages of a book

- **Date:** 31 December 2026
- **Decided by:** session, step 5.5
- **Status:** accepted

## Situation

Books, notebooks and papers come as a PDF or as a photograph of each page. A browser can show a PDF by itself, but
only as a whole: whoever wants page 212 loads 500 MB first, and an old telephone gives up. A PDF is also a small
program. It can hold links, forms, other files, the name of whoever has scanned it, and text that nobody sees. And
the programs that open it are as large and as full of holes as those for pictures ([ADR
0039](0039-copies-for-the-pages.md)).

## Decision

- **We draw every page as a picture**, 2600 points long, and make the same copies of it as of a photograph. What
  the site shows is always such a picture. So a book of photographs and a PDF look the same to a reader, and nothing
  that hides in a PDF reaches them. The PDF itself stays with the originals, and only its contributor gets it.
- **Poppler draws them** (`pdfinfo`, `pdftoppm`), behind the same lock as the other programs. A page may take
  three minutes.
- **One page after another, and each is written down** (`archive_page`). A large book needs half an hour. If the
  worker has to stop, the next one goes on with the first page that is missing. A page is brought to the storage
  before it is written down, so what the table names is there.
- **A book is ready once all its pages are.** Nobody sees half a book. If one page cannot be drawn, the whole file
  is refused, and what was drawn of it goes away: a reader could not tell a missing page from an empty one.
- **The first page stands for the book** in lists, and wherever nobody asks for a certain page. The address of a file
  takes a page: `GET /api/v1/archive/files/{id}/views/{name}?page=212`.
- **At most 2,000 pages and 500 MB.** Locked books are refused. We could open many of them, but then we would
  publish what somebody has locked.
- **Nothing can be hidden in a page.** Covering a face is for photographs, where people stand by chance. A paper of
  which others may not see everything is not for the archive.
- **One hand of the worker never takes a book.** Otherwise four people with large books would keep everybody else
  waiting for the code with which they sign in.
- **What a PDF says in its hidden text is not used.** It comes from some program of the past, often reads Bulgarian
  as Russian, and can say something else than the page shows. We read the pictures ourselves, in the next part of
  this step.

## Rejected

- **Showing the PDF with `pdf.js`**: 400 kB of program for each reader, the whole file on their telephone, and every
  name inside it public.
- **Cutting the PDF into files of one page**: smaller, but still a PDF with everything that hides in it.
- **Pictures cut into tiles** for zooming: fifty files for each page, a million for sixty books. 2600 points show the
  smallest print of a newspaper; whoever needs more asks for the original.
- **Drawing a page when somebody first asks for it**: the first reader of each page waits, and the site would need
  the original and the programs.
- **An event for each page**: faster with many workers, but then nobody knows when the book is ready without
  counting, and a book of 2,000 pages would fill the queue that letters wait in.

## Consequences

- A page of a scanned book takes about a second and 0.7 MB (measured on four pages from 1867 to 1919, on 31 December
  2026). So a book of 300 pages is ready after some five minutes, and takes 200 MB beside its original. What that costs
  is counted in 5H.
- A document that names no fonts is drawn with ours (`fonts-liberation`), which know Bulgarian letters. It may look a
  little different from what its author saw.
- Small letters on a very large page, such as a map, are not readable at 2600 points. Maps are better sent as
  pictures.
