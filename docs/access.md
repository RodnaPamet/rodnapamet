# Who may do what

One table in the code decides this: `packages/domain/src/access/policy.ts`. What stands below is written
from it with `pnpm access-table`, and a test fails when the two differ.

<!-- table -->

| What                                                                    | From age | Visitor | Member | Trusted | Steward | Moderator   | Admin       |
| ----------------------------------------------------------------------- | -------- | ------- | ------ | ------- | ------- | ----------- | ----------- |
| Tell us that something is wrong or harmful, or ask us to remove it      |          | yes     | yes    | yes     | yes     | yes         | yes         |
| Send pictures, books, recordings and stories to an archive              | 14       |         | yes    | yes     | yes     | yes         | yes         |
| Keep a family tree and a crest                                          | 14       |         | yes    | yes     | yes     | yes         | yes         |
| Suggest a correction with a source                                      | 14       |         | yes    | yes     | yes     | yes         | yes         |
| Agree to something that we do only with their consent, such as our news | 14       |         | yes    | yes     | yes     | yes         | yes         |
| Publish at once what does not always need a review                      | 14       |         |        | yes     |         |             |             |
| Publish something about a living person, once it is reviewed            | 18       |         | yes    | yes     | yes     | yes         | yes         |
| Be found by relatives who look for them                                 | 18       |         | yes    | yes     | yes     | yes         | yes         |
| Get messages from people they do not know                               | 18       |         | yes    | yes     | yes     | yes         | yes         |
| Apply to be the steward of a settlement                                 | 18       |         | yes    | yes     | yes     | yes         | yes         |
| Accept or decline a correction                                          | 18       |         |        |         | at home | yes         | yes         |
| See what waits for a review, and decide about it                        | 18       |         |        |         |         | not at home | not at home |
| See reports, and who sent them                                          | 18       |         |        |         |         | not at home | not at home |
| See requests to remove something                                        | 18       |         |        |         |         | not at home | not at home |
| See who has agreed to what, and the evidence for it                     | 18       |         |        |         |         | not at home | not at home |
| See a private message that was reported                                 | 18       |         |        |         |         | yes         | yes         |
| Find a member and open what we have about them                          | 18       |         |        |         |         | yes         | yes         |
| Close an account for some time                                          | 18       |         |        |         |         | yes         | yes         |
| Correct an age that a member has typed wrong                            | 18       |         |        |         |         | yes         | yes         |
| Give a lost account back, together with another of the team             | 18       |         |        |         |         | yes         | yes         |
| See who of the team has done what                                       | 18       |         |        |         |         | yes         | yes         |
| Make somebody who applies the steward of a settlement, and end that     | 18       |         |        |         |         | yes         | yes         |
| Add a place that members miss, or decline it                            | 18       |         |        |         |         | yes         | yes         |
| See what people ask about their personal data, and answer it            | 18       |         |        |         |         |             | yes         |
| Give one member more space for files than everybody has                 | 18       |         |        |         |         |             | yes         |
| Give a role of another kind and take it away                            | 18       |         |        |         |         |             | yes         |

<!-- end -->

- **At home** means in the settlements of which somebody is a steward. A steward may know the people there,
  so nobody who is one sees reports, requests, consent or waiting items from their own settlement, even if
  they are also a moderator or an admin.
- **From age** is checked for everybody, whatever their role. Members who have not told us their age have the
  rights of a visitor. Nobody under 14 has a profile.
- **Every role adds to what a member may do.** Roles do not contain each other: an admin who should also
  publish without a review gets the role "trusted" as well.
- **Moderators and admins** have the powers of their role only when they have signed in with both steps, and
  only with the app that they had when they got the role. Whoever takes over an account and puts an app of
  their own into it gets no power with it. After a change of the app somebody gives the role again.

- **Whoever is suspended** has the rights of a visitor, whatever their role. What is their own stays open to
  them: signing in, the copy of their data, taking a consent back and leaving
  ([ADR 0022](adr/0022-suspension.md)).

## What this table does not say

- Whether something is somebody's own. The policies of the tables in the database decide that, row by row.
- What anybody sees of a living person. That is the visibility function (step 3.4).
- Which contributions always need a review, also from trusted members: living people, recordings, children
  and documents made after 1950 (decision D4).

## How the code uses it

- An address of the API names an action: `access: whoMay('appoint')`.
- A use case that gives power or opens personal data asks `may()` once more, inside its transaction.
- An action whose answer depends on the settlement does not compile without one.

How roles are given and taken away: [procedures/roles.md](procedures/roles.md). How an account is suspended:
[procedures/suspension.md](procedures/suspension.md). How members sign in: [accounts.md](accounts.md). How we sign
somebody out, or everybody: [procedures/sign-out.md](procedures/sign-out.md).
