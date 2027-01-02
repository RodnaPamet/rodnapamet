'use client';

import type { CoverWish } from '@rodnapamet/contracts';
import { SelectField } from '@rodnapamet/ui';
import { useState } from 'react';
import { type Hiding, useHiding } from '../../contribute/hiding.ts';
import { Picture } from '../../contribute/Picture.tsx';
import { Placing } from '../../contribute/questions/Placing.tsx';
import { Veils } from '../../contribute/Veils.tsx';
import { filled } from '../../forms/filled.ts';
import { type About, CoverForm } from './CoverForm.tsx';
import { COVER } from './words.ts';

interface Covered {
  readonly file: string;
  readonly name: string;
}

/** The circles lie on the picture that everybody will see, so what was covered before is covered already. */
export function CoverPictures({
  pictures,
  ...about
}: About & { readonly pictures: readonly [Covered, ...Covered[]] }) {
  const words = COVER[about.language].seen;
  const [draft, setDraft] = useState<Hiding>({ showsLiving: true });
  const [chosen, setChosen] = useState(pictures[0]);
  const { around, onPicture, asked, onLeave } = useHiding(chosen.file, draft, setDraft, words);
  const hidden: CoverWish['hidden'] = draft.hidden ?? [];
  const others = pictures.filter(
    ({ file }) => file !== chosen.file && hidden.some((one) => one.file === file),
  );
  return (
    <>
      <p>{words.about}</p>
      {pictures.length > 1 && (
        <SelectField
          label={words.which}
          value={chosen.file}
          onChange={({ currentTarget: { value } }) => {
            onLeave();
            setChosen(pictures.find(({ file }) => file === value) ?? pictures[0]);
          }}
        >
          {pictures.map(({ file, name }) => (
            <option key={file} value={file}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
      <Placing {...around}>
        <Picture
          key={chosen.file}
          src={filled(about.paths.view, { id: about.id, file: chosen.file, name: 'medium' })}
          alt={chosen.name}
          marks={[]}
          {...onPicture}
        />
      </Placing>
      <CoverForm {...about} part="hidden" wish={{ hidden, muted: [] }}>
        <Veils
          veils={asked.veils ?? []}
          adder={asked.adder}
          onMove={asked.onMove}
          onAdd={asked.onAdd}
          texts={words}
        />
        {others.length > 0 && (
          <p>{filled(words.more, { names: others.map(({ name }) => name).join(', ') })}</p>
        )}
      </CoverForm>
    </>
  );
}
