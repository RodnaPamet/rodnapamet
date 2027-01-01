'use client';

import type { ListedReports, OpenedReport } from '@rodnapamet/contracts';
import { requestNumber } from '@rodnapamet/domain';
import { Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import css from '../accounts/Devices.module.css';
import { useBehindHash } from '../forms/hooks.ts';
import { OnlyTeam } from './OnlyTeam.tsx';
import { Open } from './Open.tsx';
import { Rest, usePages } from './Pages.tsx';
import { Report, stateOf, type AboutReport } from './Report.tsx';
import { filled } from './texts.ts';
import { isAccountNumber } from './wish.ts';

type Listed = ListedReports['reports'][number];

interface About extends AboutReport {
  readonly paths: AboutReport['paths'] & Readonly<Record<'list' | 'open', string>>;
}

/** What people say about items in the archive, for whoever of our team may answer. */
export function Reports({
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
  const named = useBehindHash();
  const [isAnswered, setIsAnswered] = useState(false);
  const [opened, setOpened] = useState<OpenedReport>();
  const [said, setSaid] = useState<string>();
  const place = useRef<HTMLDivElement>(null);
  const { paths, texts, onStale } = about;

  const show = (report: OpenedReport | undefined, words?: string) => {
    flushSync(() => {
      setOpened(report);
    });
    // The button that asked for this goes away, and the focus would go with it.
    place.current?.focus();
    setSaid(words);
  };
  const open = {
    path: paths.open,
    texts,
    onOpened: (report: unknown) => {
      show(report as OpenedReport);
    },
    onStale,
  };

  return (
    <div ref={place} tabIndex={-1}>
      {opened ? (
        <Report
          report={opened}
          onClose={(words) => {
            show(undefined, words);
          }}
          {...about}
        />
      ) : (
        <>
          {/* It comes with a link from a letter to our team. */}
          {isAccountNumber(named) && (
            <p>
              <Open {...open} id={named}>
                {filled(texts.openOne, { number: requestNumber(named) })}
              </Open>
            </p>
          )}
          <List
            key={String(isAnswered)}
            path={`${paths.list}?${isAnswered ? 'answered=yes' : ''}`}
            none={isAnswered ? texts.noneAnswered : texts.none}
            again={again}
            open={({ id, number }) => (
              <Open {...open} id={id} name={filled(texts.openOne, { number })}>
                {texts.open}
              </Open>
            )}
            {...about}
          />
          <p>
            <TextButton
              onClick={() => {
                setIsAnswered(!isAnswered);
              }}
            >
              {isAnswered ? texts.showWaiting : texts.showAnswered}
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
  again,
  open,
  language,
  texts,
  onStale,
}: Pick<About, 'language' | 'texts' | 'onStale'> & {
  readonly path: string;
  /** What to say of an empty list. */
  readonly none: string;
  readonly again: string;
  readonly open: (report: Listed) => ReactNode;
}) {
  const pages = usePages<ListedReports>(path, onStale);
  const reports = pages.parts.flatMap((part) => part.reports);
  return (
    <>
      {pages.state === 'resting' && reports.length === 0 && <p>{none}</p>}
      {reports.length > 0 && (
        <ul className={css['devices']}>
          {reports.map((report) => (
            <li key={report.id}>
              <div>
                <b>{report.item.title ?? texts.untitled}</b>
                <span>
                  {report.number}: {texts.kinds[report.kind]}
                </span>
                <span>{stateOf(report, texts, language)}</span>
              </div>
              {open(report)}
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}
