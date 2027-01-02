'use client';

import type { OpenedRecognition, RecognitionsToDecide } from '@rodnapamet/contracts';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/locales.ts';
import { ConfirmDeath } from '../../team/confirming/ConfirmDeath.tsx';
import { Desk, type Opener } from '../../team/Desk.tsx';
import { Open } from '../../team/Open.tsx';
import { Rest, usePages } from '../../team/Pages.tsx';
import { Told } from './Told.tsx';
import { DECIDING } from './words.ts';

type Waiting = RecognitionsToDecide['recognitions'][number];

/** The list, where one of them is opened and decided, the first picture of an item, and the pages of items. */
export type DecidePaths = Readonly<
  Record<'recognised' | 'openRecognised' | 'decide' | 'views' | 'items', string>
>;

interface About {
  readonly paths: DecidePaths;
  readonly again: string;
  readonly language: Locale;
  /** Nobody is signed in any more. */
  readonly onStale: () => void;
}

/** Those whom members have recognised in the pictures of others. Nobody reads a name before one of us confirms it. */
export function ToDecide(about: About) {
  const { paths, language, onStale } = about;
  const texts = DECIDING[language];
  return (
    <>
      <h2>{texts.title}</h2>
      <p>{texts.about}</p>
      <Desk
        path={paths.openRecognised}
        {...{ texts, onStale }}
        list={(open) => <List {...about} open={open} />}
      >
        {(answer, onDone) => {
          const opened = answer as OpenedRecognition;
          const { id, isAgreed } = opened;
          return (
            <>
              <Told one={opened} views={paths.views} items={paths.items} language={language}>
                {isAgreed ? texts.agreed : texts.silent}
              </Told>
              <ConfirmDeath
                path={paths.decide}
                more={{ isConfirmed: true }}
                taken={texts.taken}
                {...{ id, language, onDone, onStale }}
              />
              <Open
                path={paths.decide}
                content={{ isConfirmed: false }}
                {...{ id, texts, onStale }}
                onOpened={() => {
                  onDone(texts.declined);
                }}
              >
                {texts.decline}
              </Open>
            </>
          );
        }}
      </Desk>
    </>
  );
}

function List({ paths, again, language, onStale, open }: About & { readonly open: Opener }) {
  const texts = DECIDING[language];
  const pages = usePages<RecognitionsToDecide>(`${paths.recognised}?`, onStale);
  const all = pages.parts.flatMap(({ recognitions }) => recognitions);
  const titleOf = ({ item }: Waiting) => item.title ?? texts.untitled;
  return (
    <>
      {pages.state === 'resting' && all.length === 0 && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {all.map((one) => (
          <li key={one.id}>
            <div>
              <b>
                <a href={`${paths.items}/${one.item.id}`}>{titleOf(one)}</a>
              </b>
              <span>{one.isAgreed ? texts.agreed : texts.silent}</span>
            </div>
            {open(one.id, filled(texts.openOne, { title: titleOf(one) }))}
          </li>
        ))}
      </ul>
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}
