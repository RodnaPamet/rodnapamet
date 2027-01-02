'use client';

import type { Deaths as Listed, OpenedDeath } from '@rodnapamet/contracts';
import { Facts, Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import css from '../accounts/Devices.module.css';
import type { Locale } from '../i18n/locales.ts';
import { ConfirmDeath } from './confirming/ConfirmDeath.tsx';
import { OnlyTeam } from './OnlyTeam.tsx';
import { Open } from './Open.tsx';
import { Rest, usePages } from './Pages.tsx';
import { filled, type DeathTexts } from './texts.ts';

type Doubtful = Listed['deaths'][number];

interface About {
  /** The list, where one of them is opened and confirmed, and the pages of items. */
  readonly paths: Readonly<Record<'list' | 'open' | 'confirm' | 'items', string>>;
  readonly language: Locale;
  readonly texts: DeathTexts;
  /** What somebody is in an item, such as "on the photograph". */
  readonly roles: Readonly<Record<Doubtful['role'], string>>;
  /** Nobody is signed in any more. */
  readonly onStale: () => void;
}

/** The people of whom only the contributor says that they have died, for whoever of our team can confirm it. */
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
  return (
    <OnlyTeam profile={profile} home={home} texts={missing}>
      {(_viewer, onStale) => <Desk {...about} again={missing.again} onStale={onStale} />}
    </OnlyTeam>
  );
}

function Desk({ again, ...about }: About & { readonly again: string }) {
  const [opened, setOpened] = useState<OpenedDeath>();
  const [said, setSaid] = useState<string>();
  const place = useRef<HTMLDivElement>(null);
  const { paths, texts, roles, onStale } = about;

  const show = (person: OpenedDeath | undefined, words?: string) => {
    flushSync(() => {
      setOpened(person);
    });
    // The button that asked for this goes away, and the focus would go with it.
    place.current?.focus();
    setSaid(words);
  };
  const titleOf = ({ item }: Doubtful) => item.title ?? texts.untitled;
  const linkTo = (one: Doubtful) => <a href={`${paths.items}/${one.item.id}`}>{titleOf(one)}</a>;

  return (
    <div ref={place} tabIndex={-1}>
      {opened ? (
        <>
          <p>
            <TextButton
              onClick={() => {
                show(undefined);
              }}
            >
              {texts.all}
            </TextButton>
          </p>
          <Facts
            facts={[
              { name: texts.opened.name, value: opened.name },
              { name: texts.opened.born, value: opened.bornIn ?? texts.opened.unknown },
              { name: texts.opened.died, value: opened.diedIn ?? texts.opened.unknown },
              { name: texts.opened.role, value: roles[opened.role] },
              { name: texts.opened.item, value: linkTo(opened) },
            ]}
          />
          <ConfirmDeath
            path={paths.confirm}
            id={opened.id}
            language={about.language}
            onDone={(words) => {
              show(undefined, words);
            }}
            onStale={onStale}
          />
        </>
      ) : (
        <List again={again} {...about}>
          {(one) => (
            <li key={one.id}>
              <div>
                <b>{linkTo(one)}</b>
                <span>{roles[one.role]}</span>
              </div>
              <Open
                path={paths.open}
                id={one.id}
                name={filled(texts.openOne, { title: titleOf(one) })}
                texts={texts}
                onOpened={(person) => {
                  show(person as OpenedDeath);
                }}
                onStale={onStale}
              >
                {texts.open}
              </Open>
            </li>
          )}
        </List>
      )}
      <Notice>{said}</Notice>
    </div>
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
