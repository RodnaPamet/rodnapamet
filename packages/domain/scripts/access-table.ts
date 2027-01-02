import { may, POLICY, type Action, type LocalAction, type Rule } from '../src/access/policy.ts';
import type { Role, Standing } from '../src/access/standing.ts';

/** Without a line here a new action does not compile. */
const WORDS: Readonly<Record<Action, string>> = {
  report: 'Tell us that something is wrong or harmful, or ask us to remove it',
  contribute: 'Send pictures, books, recordings and stories to an archive',
  keep_tree: 'Keep a family tree and a crest',
  suggest_correction: 'Suggest a correction with a source',
  give_consent: 'Agree to something that we do only with their consent, such as our news',
  publish_unreviewed: 'Publish at once what does not always need a review',
  publish_living: 'Publish something about a living person, once it is reviewed',
  be_found: 'Be found by relatives who look for them',
  be_contacted: 'Get messages from people they do not know',
  become_steward: 'Apply to be the steward of a settlement',
  decide_correction: 'Accept or decline a correction',
  review_item: 'See what waits for a review, and decide about it',
  see_report: 'See reports, and who sent them',
  see_removal: 'See requests to remove something',
  see_consent: 'See who has agreed to what, and the evidence for it',
  see_message: 'See a private message that was reported',
  see_member: 'Find a member and open what we have about them',
  suspend_member: 'Close an account for some time',
  correct_age: 'Correct an age that a member has typed wrong',
  give_space: 'Give one member more space for files than everybody has',
  recover_account: 'Give a lost account back, together with another of the team',
  see_audit: 'See who of the team has done what',
  appoint_steward: 'Make somebody who applies the steward of a settlement, and end that',
  add_place: 'Add a place that members miss, or decline it',
  answer_request: 'See what people ask about their personal data, and answer it',
  appoint: 'Give a role of another kind and take it away',
};

/** Every member has what is in the second column. A role adds to it. */
const COLUMNS: readonly (readonly [string, readonly Role[] | undefined])[] = [
  ['Visitor', undefined],
  ['Member', []],
  ['Trusted', ['trusted']],
  ['Steward', ['steward']],
  ['Moderator', ['moderator']],
  ['Admin', ['admin']],
];

/** What a person would answer. It is found by asking the policy, and not by reading its rules. */
function answer(action: Action, roles: readonly Role[] | undefined): string {
  const who: Standing | undefined = roles && {
    ...{ age: 'grown', suspended: false },
    ...{ roles, stewardOf: ['home'] },
  };
  const at = (home: string) => may(who, action as LocalAction, home);
  if (at('home')) return at('away') ? 'yes' : 'at home';
  return at('away') ? 'not at home' : '';
}

const ages = ({ age }: Rule) => (age === 0 ? '' : String(age));

function table(rows: readonly (readonly string[])[]): string {
  const [head = [], ...rest] = rows;
  const widths = head.map((_, column) => Math.max(...rows.map((row) => row[column]?.length ?? 0)));
  const line = (row: readonly string[], fill = ' ') =>
    `| ${row.map((cell, column) => cell.padEnd(widths[column] ?? 0, fill)).join(' | ')} |`;
  return [
    line(head),
    line(
      head.map(() => ''),
      '-',
    ),
    ...rest.map((row) => line(row)),
  ].join('\n');
}

export const accessTable = (): string =>
  table([
    ['What', 'From age', ...COLUMNS.map(([name]) => name)],
    ...(Object.keys(POLICY) as Action[]).map((action) => [
      WORDS[action],
      ages(POLICY[action]),
      ...COLUMNS.map(([, roles]) => answer(action, roles)),
    ]),
  ]);

/** Puts the table between the two marks in docs/access.md. Everything around it is written by people. */
export const withAccessTable = (page: string): string =>
  page.replace(
    /<!-- table -->[^]*<!-- end -->/u,
    () => `<!-- table -->\n\n${accessTable()}\n\n<!-- end -->`,
  );
