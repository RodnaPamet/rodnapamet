# 0042. Hiding the faces of living people

- **Date:** 31 December 2026
- **Decided by:** session, step 5.4
- **Status:** accepted

## Situation

A photograph of a wedding in 1975 shows the bride's grandmother, whom the village wants to see, and twenty people
who are alive and have never heard of us. The archive shows somebody who is alive only with their consent. To ask
all twenty is more than a family will do, and to leave the photograph out loses the grandmother.

## Decision

- **Contributors cover the faces themselves.** When they say that somebody on a photograph may be alive, they touch
  each face. A circle covers it, which can be moved and made larger, also with the arrow keys. A yes without a
  circle is not taken.
- **We do not ask about a photograph that is older than 110 years.** Nobody on it is alive. The answer is then no,
  and it is asked for again if the date changes.
- **A covered face is gone, not blurred.** Of what lies in the circle, the copies hold nine blots of colour.
  Programs can guess a face from a blur, and from a fine mosaic. From nine blots they can guess a hat.
- **A place is a circle in thousandths of the picture.** So it is the same place in all copies, whatever their
  size. It is a little larger in the copies than somebody has drawn it.
- **The copies are drawn again from the original** and lie in the storage under a key that is made from the hidden
  places. If the places change, the key changes too. So no old address leads to a copy that shows more, and nobody
  has to wait for a memory between us and the reader to forget something.
- **Until the new copies are there, nobody but the contributor sees a picture.** The database gives the key of the
  copies that hide everything, whether they exist yet or not. An item goes on to review only after they have been
  drawn.
- **The contributor sees the whole picture while the item is a draft**, and afterwards what everybody sees. Their
  original stays as it was. Only they can open it, as before ([ADR 0039](0039-copies-for-the-pages.md)).
- **Places can change only while the item is a draft.** After that, taking the item back is the way.
- **Somebody of us still looks at every item with living people** before it is shown. A person at the edge of the
  picture is easily forgotten.
- **No program looks for faces.** It would have to measure the faces of people who have not agreed to that, and it
  would miss those in the last row, on whom the contributor would then not look twice.

## Alternatives

- _Blurring._ It looks kinder. It can be undone too often.
- _Covering in the browser and sending only the covered picture._ We would never have the face at all. But the
  archive keeps originals for the time when everybody on them has died, and a picture from a browser is a smaller
  one.
- _Covering the whole person._ Clothes and place can give somebody away as well. The circle can be made as large as
  the person, and the contributor knows whether that is needed.
- _One hidden copy for all, made after the review._ The people who review would then see the faces of strangers,
  for no reason.

## What follows

- Consent of the people themselves is the other way, and it comes next: with it, a face stays as it is.
- The originals hold faces that nobody may see. They are personal data for as long as these people live, which the
  record of what we keep has to say.
- An item with several photographs is taken when a face is covered in one of them. Whether the others need it, only
  a person can tell, and the review asks for it.
