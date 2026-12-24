'use client';

import type { ListedRecoveries } from '@rodnapamet/contracts';
import { Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import css from '../accounts/Devices.module.css';
import { OnlyTeam } from './OnlyTeam.tsx';
import { Rest, usePages } from './Pages.tsx';
import { Recovery, stateOf, whoDid, type AboutRecovery, type Listed } from './Recovery.tsx';

interface About extends AboutRecovery {
  readonly paths: AboutRecovery['paths'] & Readonly<Record<'list', string>>;
  /** Asks again for a list that did not come. */
  readonly again: string;
}

/** The lost accounts that our team gives back. All of us see them, whoever began. */
export function Recoveries({
  profile,
  home,
  missing,
  ...about
}: Omit<About, 'onStale' | 'again'> & {
  readonly profile: string;
  readonly home: string;
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}) {
  return (
    <OnlyTeam profile={profile} home={home} texts={missing}>
      {(_, onStale) => <Desk {...about} again={missing.again} onStale={onStale} />}
    </OnlyTeam>
  );
}

function Desk(about: About) {
  const { paths, texts } = about;
  const [isEnded, setIsEnded] = useState(false);
  const [shown, setShown] = useState<Listed>();
  const [said, setSaid] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  const show = (recovery: Listed | undefined, words?: string) => {
    flushSync(() => {
      setShown(recovery);
    });
    // The button that asked for this goes away, and the focus would go with it.
    place.current?.focus();
    setSaid(words);
  };

  return (
    <div ref={place} tabIndex={-1}>
      {shown ? (
        <Recovery
          recovery={shown}
          onChange={(words) => {
            show(undefined, words);
          }}
          {...about}
        />
      ) : (
        <>
          <List
            key={String(isEnded)}
            path={`${paths.list}?${isEnded ? 'ended=yes' : ''}`}
            none={isEnded ? texts.noneEnded : texts.none}
            onShow={show}
            {...about}
          />
          <p>
            <TextButton
              onClick={() => {
                setIsEnded(!isEnded);
              }}
            >
              {isEnded ? texts.showGoing : texts.showEnded}
            </TextButton>
          </p>
        </>
      )}
      <Notice>{said}</Notice>
    </div>
  );
}

function List({
  path,
  none,
  onShow,
  ...about
}: About & {
  readonly path: string;
  /** What to say of an empty list. */
  readonly none: string;
  readonly onShow: (recovery: Listed) => void;
}) {
  const { texts, again, onStale } = about;
  const pages = usePages<ListedRecoveries>(path, onStale);
  const recoveries = pages.parts.flatMap((part) => part.recoveries);
  return (
    <>
      {pages.state === 'resting' && recoveries.length === 0 && <p>{none}</p>}
      {recoveries.length > 0 && (
        <ul className={css['devices']}>
          {recoveries.map((recovery) => (
            <li key={recovery.id}>
              <div>
                <b>{stateOf(recovery, about)}</b>
                <span>{`${texts.facts.opened}: ${whoDid(recovery.opened, about)}`}</span>
              </div>
              <TextButton
                aria-label={`${texts.open}: ${recovery.member}`}
                onClick={() => {
                  onShow(recovery);
                }}
              >
                {texts.open}
              </TextButton>
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}
