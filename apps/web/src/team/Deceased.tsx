'use client';

import type { FoundMember, OpenedRequest } from '@rodnapamet/contracts';
import { LEAVING_DAYS } from '@rodnapamet/domain';
import { Dialog, Facts, Fold, Notice, TextButton } from '@rodnapamet/ui';
import { Fragment, useState } from 'react';
import { Copy } from '../accounts/Copy.tsx';
import { withDay } from '../accounts/day.ts';
import css from '../accounts/Devices.module.css';
import { Sure } from '../accounts/Sure.tsx';
import type { Locale } from '../i18n/routing.ts';
import type { AboutRequest } from './Request.tsx';
import { Search } from './Search.tsx';
import { filled, type DeskTexts } from './texts.ts';

type Reported = OpenedRequest['deceased'][number];

interface About extends AboutRequest {
  readonly request: OpenedRequest;
}

/** The accounts of whoever has died: the copies for the family, and a way to report a death. */
export function Deceased({
  onChange,
  onCopied,
  ...about
}: About & {
  readonly onChange: (request: OpenedRequest, words: string) => void;
  /** Says it without words, because the copy stands there. */
  readonly onCopied: (request: OpenedRequest) => void;
}) {
  const { request, paths, language, texts, search, onStale } = about;
  const { id, deceased } = request;
  return (
    <>
      {deceased.length > 0 && (
        <>
          <p>{texts.deceased.title}</p>
          <ul className={css['devices']}>
            {deceased.map((one) => (
              <li key={one.member}>
                <div>
                  <a href={`${paths.team}#${one.member}`}>{one.member}</a>
                  <span>{stateOf(one, texts.deceased, language)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {deceased
        .filter(({ canCopy }) => canCopy)
        .map(({ member }) => (
          <Fragment key={member}>
            <p>
              <b>{member}</b>
            </p>
            <Copy
              path={paths.copy.replace('{id}', id)}
              content={{ member }}
              texts={{ ...search, ...texts.copy }}
              onDone={() => {
                const copiedAt = new Date().toISOString();
                onCopied({
                  ...request,
                  deceased: deceased.map((one) =>
                    one.member === member ? { ...one, copiedAt } : one,
                  ),
                });
              }}
              onStale={onStale}
            />
          </Fragment>
        ))}
      {request.closedAt === null && (
        <Fold title={texts.report.title}>
          <p>{texts.report.how}</p>
          <Search
            path={paths.find}
            texts={search}
            onStale={onStale}
            show={(member) => (
              <Report
                member={member}
                onDone={(leavesAt) => {
                  const others = deceased.filter((one) => one.member !== member.id);
                  const one = { member: member.id, leavesAt, canCopy: false, copiedAt: null };
                  onChange({ ...request, deceased: [...others, one] }, texts.report.done);
                }}
                {...about}
              />
            )}
          />
        </Fold>
      )}
    </>
  );
}

/** The account that somebody has found, and the button that reports the death of its member. */
function Report({
  member: { id, since, isYou },
  request,
  paths,
  language,
  texts,
  search,
  onDone,
  onStale,
}: About & {
  readonly member: FoundMember;
  readonly onDone: (leavesAt: string) => void;
}) {
  const [isAsking, setIsAsking] = useState(false);
  const [hasChanged, setHasChanged] = useState(false);
  const { report } = texts;
  const close = () => {
    setIsAsking(false);
  };
  const isReported = request.deceased.some(
    ({ member, leavesAt }) => member === id && leavesAt !== null,
  );
  return (
    <>
      <Facts
        facts={[
          { name: report.number, value: id },
          { name: report.since, value: withDay('{day}', since, language) },
        ]}
      />
      {isYou && <p>{report.isYou}</p>}
      {isReported && <p>{report.isReported}</p>}
      {!isYou && !isReported && (
        <>
          <p>
            {/* In a tab of its own, because this request would have to be opened anew. */}
            <a href={`${paths.team}#${id}`} target="_blank">
              {report.compare}
            </a>
          </p>
          <TextButton
            onClick={() => {
              setIsAsking(true);
            }}
          >
            {report.submit}
          </TextButton>
        </>
      )}
      {isAsking && (
        <Dialog title={report.submit} closeLabel={texts.close} open onClose={close}>
          <Sure
            method="POST"
            path={paths.report.replace('{id}', request.id)}
            content={{ member: id }}
            how={filled(report.sure, { days: LEAVING_DAYS })}
            button={report.submit}
            failed={search.failed}
            taken={texts.answer.taken}
            onDone={(answer) => {
              close();
              onDone((answer as { leavesAt: string }).leavesAt);
            }}
            onStale={() => {
              close();
              setHasChanged(true);
              onStale();
            }}
          />
        </Dialog>
      )}
      <Notice>{hasChanged && texts.changed}</Notice>
    </>
  );
}

/** What happens to the account of somebody whose death was reported. */
function stateOf(
  { leavesAt, canCopy, copiedAt }: Reported,
  texts: DeskTexts['deceased'],
  language: Locale,
): string {
  if (copiedAt !== null) return withDay(texts.copied, copiedAt, language);
  if (canCopy) return texts.ready;
  if (leavesAt === null) return texts.stays;
  const isOver = Date.parse(leavesAt) <= Date.now();
  return isOver ? texts.over : withDay(texts.objects, leavesAt, language);
}
