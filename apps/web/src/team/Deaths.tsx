'use client';

import type { Deaths as Listed, OpenedDeath } from '@rodnapamet/contracts';
import { Facts } from '@rodnapamet/ui';
import type { ComponentProps, ReactNode } from 'react';
import css from '../accounts/Devices.module.css';
import type { Locale } from '../i18n/locales.ts';
import { ToDecide, type DecidePaths } from '../recognised/deciding/ToDecide.tsx';
import { ConfirmDeath } from './confirming/ConfirmDeath.tsx';
import { Desk } from './Desk.tsx';
import { OnlyTeam } from './OnlyTeam.tsx';
import { Rest, usePages } from './Pages.tsx';
import { filled, type DeathTexts } from './texts.ts';

type Doubtful = Listed['deaths'][number];

interface About {
  /** The list, where one of them is opened and confirmed, and the pages of items. */
  readonly paths: Readonly<Record<'list' | 'open' | 'confirm' | 'items', string>> & DecidePaths;
  readonly language: Locale;
  readonly texts: DeathTexts;
  /** What somebody is in an item, such as "on the photograph". */
  readonly roles: Readonly<Record<Doubtful['role'], string>>;
  /** Nobody is signed in any more. */
  readonly onStale: () => void;
}

/**
 * The people of whom only the contributor says that they have died, and those whom somebody else has recognised, for
 * whoever of our team can confirm it.
 */
export function Deaths({
  profile,
  home,
  missing,
  ...about
}: Omit<About, 'onStale'> & {
  /** Where one asks who is signed in. */
  readonly profile: string;
  readonly home: string;
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}) {
  const { paths, language } = about;
  return (
    <OnlyTeam profile={profile} home={home} texts={missing}>
      {(_viewer, onStale) => (
        <>
          <Doubted {...about} again={missing.again} onStale={onStale} />
          <ToDecide {...{ paths, language, onStale }} again={missing.again} />
        </>
      )}
    </OnlyTeam>
  );
}

function Doubted({ again, ...about }: About & { readonly again: string }) {
  const { paths, texts, roles, language, onStale } = about;
  const titleOf = ({ item }: Doubtful) => item.title ?? texts.untitled;
  const linkTo = (one: Doubtful) => <a href={`${paths.items}/${one.item.id}`}>{titleOf(one)}</a>;
  return (
    <Desk
      path={paths.open}
      {...{ texts, onStale }}
      list={(open) => (
        <List again={again} {...about}>
          {(one) => (
            <li key={one.id}>
              <div>
                <b>{linkTo(one)}</b>
                <span>{roles[one.role]}</span>
              </div>
              {open(one.id, filled(texts.openOne, { title: titleOf(one) }))}
            </li>
          )}
        </List>
      )}
    >
      {(answer, onDone) => {
        const opened = answer as OpenedDeath;
        return (
          <>
            <Facts
              facts={[
                { name: texts.opened.name, value: opened.name },
                { name: texts.opened.born, value: opened.bornIn ?? texts.opened.unknown },
                { name: texts.opened.died, value: opened.diedIn ?? texts.opened.unknown },
                { name: texts.opened.role, value: roles[opened.role] },
                { name: texts.opened.item, value: linkTo(opened) },
              ]}
            />
            <ConfirmDeath path={paths.confirm} id={opened.id} {...{ language, onDone, onStale }} />
          </>
        );
      }}
    </Desk>
  );
}

function List({
  paths,
  texts,
  again,
  onStale,
  children,
}: Pick<About, 'paths' | 'texts' | 'onStale'> & {
  readonly again: string;
  readonly children: (one: Doubtful) => ReactNode;
}) {
  const pages = usePages<Listed>(`${paths.list}?`, onStale);
  const deaths = pages.parts.flatMap((part) => part.deaths);
  return (
    <>
      {pages.state === 'resting' && deaths.length === 0 && <p>{texts.none}</p>}
      {deaths.length > 0 && <ul className={css['devices']}>{deaths.map(children)}</ul>}
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}
