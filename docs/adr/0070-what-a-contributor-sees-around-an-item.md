# 0070. What a contributor sees around an item

- **Date:** 2 January 2027
- **Decided by:** session, step 5.10
- **Status:** accepted

## Situation

"Моите записи" shows a member what they have brought. Four things around an item had no place yet. Pages that were
photographed one by one stayed in the order of their file names. A member saw only their last correction of a text,
and only beside the page that it was about. A name could wait for the word of a second person without its
contributor knowing it. And whoever had agreed to a photograph read that there was one, but not which.

## Decision

- **Pages can change places while the item is a draft.** Under the picture that somebody sees stands "Тази страница
  не е на мястото си?". They write which page it should be, and it goes there.
- **The browser sends the whole order, not one move.** The API takes every checked file of the draft exactly once.
  If a page came or went in the meantime, the lists differ, nothing changes, and the form shows what there is now.
  Files that are not checked yet keep their places.
- **The first picture stays first while people are pointed out in it.** Their marks belong to the first picture. If
  another one took its place, the marks would stand on wrong faces. The form says so, and how to go on.
- **It is offered for pictures and not for the parts of a recording or for a PDF.** A PDF brings its order with it.
  For the parts of a recording nobody has missed it yet, and the API would take it.
- **A member reads all corrections of texts that they have sent,** under "Моите записи", with the answer and its
  reason. Of an item that nobody can see at the moment the list says neither the title nor the lines.
- **Once an item is sent, its contributor reads which names wait for a second person.** It says that nobody else
  sees them yet, and that nothing more is asked of them.
- **A consent leads to the item if everybody can see that item.** Otherwise it says what kind of thing it is, as
  before. That holds for the list in the profile and for what is behind the code of a slip.
- **Our team finds a consent by the address of the item too.** The answer names nobody: it says when and how
  somebody agreed. With several consents to one item the caller tells us the day. The reason for looking stays in
  the record, as with every other way.

## Rejected

- **Dragging pages.** It does not work with a keyboard or a shaking hand, and with 100 pages not with a mouse
  either. A number does.
- **Arrows that move a page by one.** Page 40 would need 39 touches to become the first.
- **Changing the order after the item was sent.** Our team and the readers then look at another book than the one
  that was approved, and links to pages lead elsewhere.
- **Showing the title of a hidden item to whoever agreed to it.** A title can name people, and the item is hidden
  for a reason. Whoever brought it can tell them.

## Consequences

- Corrections of texts and covered places belong to a file and not to its number, so a new order breaks neither. A
  link to one page of an item that was public, was taken back and got a new order leads to another page.
- Whoever finds a wrong order in a public item of theirs can take it back, put it right and send it again.
