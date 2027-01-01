# 0056. Writing, reading and correcting while one listens

- **Date:** 1 January 2027
- **Decided by:** session, step 5.6
- **Status:** accepted

## Situation

The words of a recording have their place in the archive ([ADR 0055](0055-what-is-said-in-a-recording.md)). Now
people need to get them in and out: a granddaughter who types what her grandmother says, somebody who hears badly
and reads along, a neighbour who knows how the village is really called. All three listen and read at the same
time, often on a phone.

## Decision

- **Writing it down is a question of the form, the last one before sending, and nobody has to answer it.** The
  player stays above it. A button writes the time at which the sound is, another plays the last five seconds again.
  These two are what people who type while they listen do most.
- **It is kept while somebody types,** five seconds after the last letter, because nobody writes down an hour in
  one go. A mistake in a time is named at the field, and the rest is kept.
- **The form knows which files have a text, and not the text.** An hour of speech would make every other question
  slower. It is fetched when that question is opened.
- **On the public page the text is closed at first.** Most people come to listen. Whoever opens it sees the ten
  minutes that are heard, with the line that is heard marked. The page turns by itself as long as nobody has turned
  it by hand.
- **The time before a line is a link.** Whoever presses it hears the line, and whoever copies it can send it to
  somebody. A chapter is heard in the same way.
- **A place in a recording has an address:** `#2-125` is the second part at 2:05. Search results lead there, and so
  does the page for correcting. The sign disappears once it has been followed, so that the same link works twice.
- **The text stands in a box of its own, and only that box moves.** It keeps the line that is heard in its middle.
  Whoever moves it, with a finger, the wheel, a key or by going to a line, is left alone until they press
  „Следвайте записа“. The page around it never moves by itself.
- **Correcting a recording is the page for correcting a book,** with a player in the place of the picture. It
  begins at the first second of the text, and the whole part can be heard, because a sentence does not end after
  ten minutes.
- **A time that is not heard on that page is refused,** on the page and on the server. Otherwise a line would jump
  to other minutes of the recording, or never be reached.
- **Lines are named by how they begin and not by their number.** Nobody counts the lines of a field.
- **Those who decide hear it in the list of what waits.** The player stands behind „Чуй записа“, and nothing is
  fetched before somebody opens it.

## Alternatives

- _Turn the words into subtitles over the player._ One sees two lines at a time. Whoever reads instead of listening
  needs all of them.
- _A field for each line in the form._ It is exact, and it takes the keyboard away from people who know how to
  write a letter.
- _Move the whole page to the line that is heard._ It would take the player and the buttons away from under the
  finger of somebody who wants to press them.
- _Let somebody correct only the line that they pressed._ It is quicker for one word. The history, the deciding and
  two corrections of the same page would each need a second kind.

## Consequences

- The player, the text and the chapters of a recording know only a moment: a part and a second. Generated texts and
  the app can use the same.
- The form for recordings has one more question. In the tests of the whole way it is answered, and also left empty.
