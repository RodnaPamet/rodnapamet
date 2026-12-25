# 0031. Finding a place

- **Date:** 25 December 2026
- **Decided by:** session, step 4.5
- **Status:** accepted

## Situation

Sooner or later every form asks for a place: of a photo, a recording, a birth, a member. Whoever fills it in
knows the name from their grandmother. They write "Фердинанд" and mean Монтана, "Izgrev" and mean one of ten
villages, or "жиравна" because it sounds like that. There are 10,330 places with 25,953 names, and 527 names
in Bulgaria belong to more than one place.

## Decision

- **A name is found by its sound.** It is kept in plain Latin letters as it sounds
  ([ADR 0025](0025-the-names-of-places.md)). What somebody types may have several sounds, because "ch" is one
  thing in a passport and another in French. All of them are looked for.
- **The database collects, our own code decides.** The database gives every name that sounds the same, begins the
  same or differs by a letter or two. Then `rank()` in `packages/domain` counts what speaks against each: a name of
  former times, an ending still to come, a mistake, another region. The least comes first. These rules have no
  input or output, so hundreds of examples are tried in a moment.
- **The index has a table of its own, `settlement_search`.** One row for each different sound of a place, worked out
  anew before every deployment. Beside the sound it holds the same word without any one of its letters: two words
  with a single mistake between them have such a rest in common. It also holds the "bones", without the vowels and
  with one letter for all that people mix up, by which "Благувград" and "Благоевград" are the same. So ordinary
  indexes find mistakes as well.
- **What stands behind the name chooses among equals.** "Изгрев, Бургас", "изгрев бургаско" and "izgrev tsarevo" are
  read as a name and a municipality, region or land. Without a comma this is only a guess, so the whole is also
  looked for as one name: "Горна Баня" is not a "Горна" near "Баня".
- **An answer never goes without municipality and region**, and says by which old name it was found.
- **380 searches say whether it is good.** They were written down before the search was, by hand, with the place that
  each means. 95% must come first. The number of rows that a search reads is not in them: another test looks at
  the plan and fails when the index is not used.
- **The box follows the pattern for a combobox** of the W3C. The arrows walk through the list, a screen reader hears
  how much was found, and nothing is chosen that nobody marked or saw. After an answer that comes late, the
  list still shows what belongs to the letters in the box.
- **Nobody has to search.** `/mesta` also lists all regions and lands, and works without JavaScript.
- **We write down nothing of what people type**, because it may say where their family comes from. The endpoint is
  a `GET`, so that an answer can be asked for again without harm. The request log of our host therefore has
  the letters for 30 days, like every address that somebody opens, which the page "Лични данни" says.

## Other options

- **The trigrams of PostgreSQL (`pg_trgm`).** They compare spellings, and for short names nearly everything is alike.
  "Елена" and "Елеша" share little. They would also have to be allowed by every host.
- **Full text search.** It knows words and their endings, no mistakes and no beginnings.
- **A search server of its own.** One more machine to pay for and to look after, for a list that fits in memory.
- **The whole list in the browser.** About 200 kB for everybody who opens a form, and the rules twice.

## Consequences

- 376 of the 380 searches are right. [places.md](../places.md) names the other four.
- Whoever changes a rule sees at once what else it changes, because all searches run with the tests.
- The app gets the same endpoint. Its box is drawn when the app is.
- `settlement_name.sound` is no longer used. It goes once no running version writes it.
