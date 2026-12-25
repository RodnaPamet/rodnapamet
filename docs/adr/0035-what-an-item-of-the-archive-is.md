# 0035. What an item of the archive is

- **Date:** 25 December 2026
- **Decided by:** session, step 5.1
- **Status:** accepted

## Situation

The archive takes photographs, albums, documents, books, recordings and maps. Old things rarely say when they were
made. Where they do, the same day has two dates, because Bulgaria changed its calendar. Somebody in a photograph
may still be alive. And whoever owns a print seldom owns the right to publish it. Every later step of phase 5
builds on what we write down about these four things.

## Decision

### When it is from

- **The contributor's own words stay as they are** ("лятото на 1903 г.", "преди войната") and are what the page
  shows. Beside them stands the same date in the notation of libraries
  ([EDTF](https://www.loc.gov/standards/datetime/), a part of ISO 8601), and two days between which it lies. By
  those two days we sort and search.
- **We take a part of EDTF**: a year, a month, a day, a decade (`193X`), a century (`18XX`), "about" and "perhaps",
  and two ends, of which one may be open. In our database `1912/1918` means "once between the two". EDTF itself
  would write that as a set, `[1912..1918]`. Nobody who tells us "between 1912 and 1918" means the whole time.
- **"About" makes the time longer on both sides**: a day by one month, a month by six, a year or a decade by five
  years, a century by twenty years. EDTF leaves the length to whoever uses it.
- **Somebody has to say by which calendar a day or a month is written**: the old one (Julian), ours (Gregorian), or
  "not known". We never guess it from the year. The state changed in 1916, the Church in 1968, the neighbours at
  other times. "Not known" makes the time thirteen days longer, not two weeks wrong. Years need no calendar.

### Who is in it

- **A person in an item is a name as it was written**, whether they are shown, named, speak, or made it, where they
  are in the picture or the recording, and their years if anybody knows them. Later a mention can lead to somebody
  in a family tree (8.x). The mention stays when that link goes.
- **Everybody is living until shown otherwise.** The page names somebody only if they were born, or were already
  there, more than 110 years ago, or if the contributor says that they have died **and** somebody else says so too.
  Nobody else learns that a name was left out. The contributor reads everything that they wrote.
- **The contributor declares whether anybody who may live can be recognised or is named.** No program can see that.

### Why we may show it

- There are four reasons: it is the contributor's own work, the time of protection is over, nobody knows the
  author, or the author has agreed. The second and the fourth need a sentence that a person can check: who made it
  and when they died, or who agreed and when.
- **"Nobody knows the author" is enough only for what is older than seventy years**, by its latest possible day.
  This follows Article 1 of [Directive 2006/116/EC](https://www.legislation.gov.uk/eudr/2006/116/article/1), which
  counts seventy years from the publication, or from the making of what nobody ever published. We have not compared
  this with the Bulgarian law. A lawyer has to do that before the first release.

### Its states

- An item is a draft, uploaded, processing, in review, published, hidden or removed. For each move it is written
  who may make it: the contributor, our programs, or our team. Everything that is not written is forbidden, and a
  test asks for every pair of states.
- **Hidden and removed are two things.** Hidden is quick, and the team can take it back. Removed is for ever.
- **Seven things lead to a review**, also for a contributor whom we trust: living people, somebody under 18, a
  recording, a text later than 1950, rights that rest on somebody else's word, and an item that we have sent back
  or hidden before. The seventh is that the contributor is new.

## Consequences

- A photograph "from the thirties" is found by whoever looks for 1935, and also by whoever looks for 1938.
- Some dead people stay without a name on the page until a second member confirms their death. That is the price
  for never naming a living person by mistake.
- Every item can be given to other archives in [Dublin
  Core](https://www.dublincore.org/specifications/dublin-core/dces/), with a statement about its rights that
  machines understand. "Nobody knows the author" becomes "No Known Copyright".
