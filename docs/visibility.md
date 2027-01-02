# Who sees what about a person

One folder decides this: `packages/domain/src/visibility/`. `redact()` answers for one person and
`redactTree()` for a whole tree. An answer of the API that is about a person accepts only what these two have
made (`aboutPerson` in `packages/contracts`), and rule R6 refuses code that goes around them. Why it was built
this way is in [ADR 0015](adr/0015-who-counts-as-living.md).

## Living or deceased

Everybody is living until shown otherwise.

| What is known                                                                   | Counts as           |
| ------------------------------------------------------------------------------- | ------------------- |
| They have an account here                                                       | living              |
| There is a doubt: reported alive, disputed, living in another tree, or unlikely | living              |
| Born more than 110 years ago                                                    | deceased            |
| A child born more than 95 years ago, who counts as deceased as well             | deceased            |
| A death with a day, a place, and a source of the archive or a second member     | deceased            |
| A death or a burial that nothing confirms                                       | said to be deceased |
| Anything else                                                                   | living              |

The first line that fits decides. "Said to be deceased" is enough inside the family and for nobody else.

- An uncertain date counts from its later end, and of two dates of birth the later one counts.
- A child tells something about its parents only if it was born to them or adopted by them, and only if it
  counts as deceased itself. Otherwise a grandmother would appear because of a living daughter, and give the
  daughter away.
- "A day" may also be a year or a time between two dates. It must not lie before the birth or in the future.

## What each of them sees

| Viewer                                           | The deceased                   | Said to be deceased                                                  | The living                                                               |
| ------------------------------------------------ | ------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Outside the tree, if its owner shares it         | everything except former names | nothing                                                              | nothing, not even that they are there                                    |
| Outside the tree, if its owner does not          | nothing                        | nothing                                                              | nothing                                                                  |
| Belongs to the tree                              | everything                     | as for the living, and what those wrote who say that the person died | name, sex, links, and what they wrote themselves                         |
| Is that person, and is 18                        |                                |                                                                      | everything                                                               |
| Is that person, and is younger or of unknown age |                                |                                                                      | everything, except a former name or an adoption that somebody else wrote |

- Whoever says that somebody died opens only their own words to the family, and gets nothing for it: what
  others wrote stays closed to them too.
- That a child was adopted or taken in, or that nobody knows, is told to whoever wrote it and to the child
  once they are 18. Everybody else reads "parent", also where there is nothing to hide.
- A steward, a moderator and an admin have no line of their own. For this function they are members like
  others. Our team opens more only with a reason that is written down ([ADR 0021](adr/0021-the-record.md)).
- The name of a steward on the page of their village is not an answer about a person. It is what the steward wrote
  for this page, and our team has read it. The profile is not asked ([ADR 0033](adr/0033-stewards.md)).

## What somebody may try

Tests are named by their file in the folder above. A step means that the control belongs to a part of the
site that does not exist yet.

### An outsider, with or without an account

| They try                                                                | What stops it                                                                                                                                                             | Proof         |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Read about somebody who lives                                           | The person is not in the answer                                                                                                                                           | `leaks`       |
| Notice that somebody is missing: a gap, a count, a link to nobody       | The answer is the same, letter by letter, as if the living had never been entered                                                                                         | `leaks`       |
| Conclude it from somebody else: a mother who appears because of a child | A living child proves nothing about its parents                                                                                                                           | `evidence`    |
| Tell a tree with only living people from one that never was             | Both are not there                                                                                                                                                        | `redact`      |
| Compare the answer before and after the family adds somebody            | Both are the same. The version, the time of the last change and the number of pages must be made from what is shown                                                       | `leaks`, 8.1  |
| Guess the address of a person                                           | Ids are random, and hidden is answered like missing                                                                                                                       | 8.1           |
| Measure how long an answer takes                                        | Open. The limit of requests makes it slow work, and the time has to be measured                                                                                           | 8.1, 10.8     |
| Enter a living person in their own tree as deceased and share it        | Without a source or a second member the death counts for nobody outside. A report "this person is alive" hides them at once                                               | `living`, 5.7 |
| Confirm their own false death from a second account                     | Open. Two accounts of one person look like two people, so the report has to do it                                                                                         | 5.7, 8.4      |
| Find a living person in a photograph, a caption or a recording          | No function can see that. Whoever sends it declares it and covers the faces ([ADR 0042](adr/0042-hidden-places.md)), and a person checks. Names are told only of the dead | 5.1, 5.7      |

### A member of the tree

| They try                                                               | What stops it                                                                                                  | Proof    |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------- |
| Read the birthday or the village of a living cousin                    | Relatives see the name. What others wrote opens when the cousin agrees (8.3)                                   | `redact` |
| Call the cousin dead to read the rest                                  | It opens only their own words. What others wrote stays closed                                                  | `redact` |
| Find out who wrote something, or who has an account                    | Neither is in the answer. Only "this is you" is                                                                | `redact` |
| Learn that somebody was adopted, or had another name before a renaming | The link reads "parent", and a former name of somebody who lives is shown only to them and to whoever wrote it | `redact` |
| Learn it from the number of parents                                    | Open: more than two parents can tell it. Decided with the page for relatives                                   | 8.3      |
| Learn it from the former name of somebody deceased                     | Open: inside the tree it is shown, because it is what people search for                                        | 10.3     |

### A former relative: divorced, or removed from the tree

| They try                                                         | What stops it                                                                                 | Proof               |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------- |
| Open the tree again, also for what they wrote themselves         | Who does not belong to the tree now is an outsider, whatever they wrote                       | `leaks`             |
| Use an old link, a page that was kept, or a file they had opened | Answers of the API are never kept in between. Links and files have to end with the membership | step 1.6, 5.x, 8.12 |
| Keep what they saw while they belonged to it                     | Nothing can take that back. The rules for taking part forbid to publish it                    |                     |

### A steward

| They try                                    | What stops it                                                           | Proof       |
| ------------------------------------------- | ----------------------------------------------------------------------- | ----------- |
| Look into the trees of their own village    | The function has no place for a role: a steward is a member like others | by its type |
| See who has asked to remove something there | [access.md](access.md): never for their own settlement                  | step 3.3    |

### Somebody of our team

| They try                       | What stops it                                                                | Proof                  |
| ------------------------------ | ---------------------------------------------------------------------------- | ---------------------- |
| Look around out of curiosity   | They see what everybody sees. To see more they give a reason, and it is kept | by its type, `console` |
| Find a name in a log or a list | Logs hold ids, and lists for the team are made with the same function        | step 1.8, `console`    |
| Read the database itself       | Open. Who may, and how it is written down, comes with the server             | 1.10                   |

## What the callers have to keep to

- **One link for each child and parent.** Two links of different kinds would tell what "parent" hides. The
  database has to refuse the second one (8.1).
- **A source is an item of the archive that one of us has looked at.** A title that somebody typed is not one.
- **Everything about an answer is made after this function:** its version, its size, its pages, its name in a
  search, the text in a preview.
- **An account of somebody who died is closed first** ([ADR 0020](adr/0020-deceased.md)). Until then they count
  as living. Trees have to keep to it from 8.1, and the graph from 10.1.
- **"Unlikely" is written when a record is saved** (8.4). This function only believes it.
- **Free text, faces and voices never go through here.** They need a declaration and a review.

## The leak crawler

`pnpm build && pnpm test:leaks` starts the built site with a real database and asks it everything that can be
asked, as ten kinds of viewer: a visitor, a member who has not said how old they are, one under 18, a grown-up,
a trusted member, a steward, a moderator, an administrator, an administrator without the second step, and a
moderator who is suspended. The questions are about an eleventh, the owner, who has a row in every table with
something personal. It takes about a minute, and runs for every pull request.

**Where the questions come from.** The addresses of the API from the contracts, the pages and files from the
list that Next.js makes of the built site. Each address of the API needs a fixture in
`apps/web/tests/leaks/fixtures.ts`, which says who may ask and how. An address without one fails.

**What it finds:**

- an answer, a header or a refusal with the name, address, number or id of the owner, or the id of one of their
  rows, for somebody who may not see it;
- the name of somebody who stands only in what the owner has brought: in a title, a description, the source, the
  text that was read from a page, what was said in a recording, its chapters, the people named in it, or the
  people whom others have recognised. Each of these places holds a name of its own, so the finding says which
  one it was. What is published everybody may read, so there only the people recognised still count;
- a row of the owner that somebody else has changed, also behind a refusal;
- an answer that is different when nobody has the id or the address in the question. Where that is no secret,
  the fixture says why;
- an answer that was kept for one viewer and given to another: the owner asks first, and the others after;
- a page, the data of its server components, or a file that is not the same for everybody. What is personal
  comes only from the API ([ADR 0010](adr/0010-content-policy.md));
- a question that proves nothing, because the owner does not see their own name, those who may are refused, or
  the question was asked wrongly.

`crawler.test.ts` plants each of these mistakes in the judge. When it was built, three were also planted in the
site for a moment: a profile kept for the next viewer, a page that showed where the visitor came from, and an
address without a contract. It found all three.

**What it does not do.** How often somebody may ask is tested elsewhere, so it clears that count each time. It
does not measure how long an answer takes. People in trees do not exist yet; they join with step 8.1.
