# Parts for the new sections

The old site is a home page and a few pages of text. The new sections need lists, cards, forms and tools
that it never had. They are made only of what the old site is made of: parchment, red and green cloth, the
golden frame, the ribbon and Bulgarian stitches. All of them are in `packages/ui`.

| When a page needs                      | Use                                               | Notes                                                                                         |
| -------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Things to choose from, with a picture  | `Cards`, `Card`                                   | Without a picture a card is a piece of cloth with a star                                      |
| Things to choose from, without one     | `Rows`                                            | A name, what tells it apart, and something short at the end                                   |
| One of very many, by typing            | `SearchField`                                     | The list opens below it and pushes the page down. Every item says what tells it apart         |
| Numbers side by side                   | `Table`                                           | Moves sideways on a phone                                                                     |
| What is known about one thing          | `Facts`                                           |                                                                                               |
| More than one page of anything         | `Pager`                                           | Links, so that a page can be kept and shared                                                  |
| Parts of a section                     | `Slip`                                            | A strip of parchment, like the menu                                                           |
| Pictures to look at closely            | `Viewer`                                          | Full screen, with the arrow keys. The large picture loads only then                           |
| Pages to read, or a picture to go into | `Reader`                                          | Full screen: one page or two, larger and smaller with fingers, wheel, keys or buttons         |
| A question or a small task             | `Dialog`                                          | The browser's own dialog: it keeps the keyboard, and Escape closes it                         |
| To say that something has happened     | `Notice`                                          | Can offer to take it back. Always on the page, so that screen readers notice its text         |
| To say that a form has a problem       | `Alert`, or `error` of a field                    |                                                                                               |
| Time to load something                 | `Loading`                                         | A band that is stitched while one waits                                                       |
| Something to show where nothing is     | `Invitation`                                      | Says what is missing and how to be the first. Most villages start like this                   |
| Questions to the visitor               | `TextField`, `TextArea`, `SelectField`, `Choices` | `FileField` for files. The name stands above the field, the hint and the mistake below        |
| A tool that fills the page             | `Workbench`, `ToolGroup`, `ToolButton`            | A calm sheet of parchment, with cloth only as its frame                                       |
| A family                               | `FamilyTree`                                      | Draws people where it is told to. Where each one belongs is decided with the trees in phase 8 |

Three rules hold for all of them:

1. Cloth is for what stands around the work: headings, frames, cards without a picture. Text and tools lie
   on parchment.
2. One ribbon button on a screen, for the one thing that people come to do. Everything else is a link, a
   `TextButton` or a `ToolButton`.
3. Whatever can be taken back offers that at once, in a `Notice`. A question comes first only for what
   other people would notice, or what can not be taken back.
