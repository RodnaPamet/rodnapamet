'use client';

import {
  Choices,
  Dialog,
  FamilyTree,
  FormColumn,
  Notice,
  placeAt,
  RibbonButton,
  TextButton,
  TextField,
  ToolButton,
  ToolGroup,
  Workbench,
  type TreeFamily,
} from '@rodnapamet/ui';
import { useState } from 'react';
import { kinOf } from './kin.ts';
import type { Texts } from './texts.ts';

type Id = keyof Texts['tree']['people'];

/** Where everybody stands: column, row, and on whose side of the family. */
const PLACES: Readonly<Record<Id, readonly [number, number, 'father' | 'mother']>> = {
  stoyan: [0, 0, 'father'],
  rada: [1, 0, 'father'],
  iliya: [3, 0, 'mother'],
  mara: [4, 0, 'mother'],
  todor: [0, 1, 'father'],
  petar: [1, 1, 'father'],
  donka: [3, 1, 'mother'],
  elena: [4, 1, 'mother'],
  kalina: [1.5, 2, 'father'],
  ivan: [2.5, 2, 'father'],
  asen: [1.5, 3, 'father'],
};

const FAMILIES: readonly TreeFamily[] = [
  { parents: ['stoyan', 'rada'], children: ['todor', 'petar'] },
  { parents: ['iliya', 'mara'], children: ['donka', 'elena'] },
  { parents: ['petar', 'donka'], children: ['kalina', 'ivan'] },
  { parents: ['kalina'], children: ['asen'] },
];

const RELATIONS = ['parents', 'partners', 'siblings', 'children'] as const;

const SCALES = [0.6, 0.8, 1, 1.25] as const;

/** The editor of a family tree: the sheet, its tools and whoever is chosen. */
export function Pedigree({
  t,
  nothingSaved,
}: {
  readonly t: Texts['tree'];
  readonly nothingSaved: string;
}) {
  const [chosen, setChosen] = useState('kalina');
  const [size, setSize] = useState<number>(SCALES.indexOf(1));
  const [adding, setAdding] = useState(false);
  const [sent, setSent] = useState(false);

  const people = Object.entries(t.people).map(([id, person]) => {
    const [column, row, branch] = PLACES[id as Id];
    return { id, ...person, branch, at: placeAt(column, row) };
  });
  const nameOf = (id: string) => t.people[id as Id].name;
  const kin = kinOf(chosen, FAMILIES);

  return (
    <>
      <Workbench
        toolsLabel={t.tools}
        tools={
          <>
            <ToolGroup label={t.size}>
              <ToolButton
                disabled={size === 0}
                onClick={() => {
                  setSize(size - 1);
                }}
              >
                {t.smaller}
              </ToolButton>
              <ToolButton
                disabled={size === SCALES.length - 1}
                onClick={() => {
                  setSize(size + 1);
                }}
              >
                {t.larger}
              </ToolButton>
            </ToolGroup>
            <ToolGroup label={t.add}>
              <ToolButton
                onClick={() => {
                  setSent(false);
                  setAdding(true);
                }}
              >
                {t.add}
              </ToolButton>
            </ToolGroup>
          </>
        }
        sideLabel={t.side}
        side={
          <>
            <h2>{nameOf(chosen)}</h2>
            <p>{t.people[chosen as Id].about}</p>
            {RELATIONS.map((relation) => (
              <div key={relation}>
                <h3>{t.relations[relation]}</h3>
                {kin[relation].length === 0 ? (
                  <p>{t.nobody}</p>
                ) : (
                  <ul>
                    {kin[relation].map((id) => (
                      <li key={id}>
                        <TextButton
                          onClick={() => {
                            setChosen(id);
                          }}
                        >
                          {nameOf(id)}
                        </TextButton>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </>
        }
      >
        <FamilyTree
          label={t.label}
          people={people}
          families={FAMILIES}
          chosen={chosen}
          onChoose={setChosen}
          scale={SCALES[size] ?? 1}
        />
      </Workbench>

      <Dialog
        title={t.adding.title}
        closeLabel={t.adding.close}
        open={adding}
        onClose={() => {
          setAdding(false);
        }}
      >
        <FormColumn
          onSubmit={(event) => {
            event.preventDefault();
            setAdding(false);
            setSent(true);
          }}
        >
          <Choices question={t.adding.who} name="who" options={t.adding.options} />
          <TextField label={t.adding.name} name="name" />
          <TextField label={t.adding.born} name="born" hint={t.adding.bornHint} />
          <Choices
            question={t.adding.alive.question}
            name="alive"
            options={t.adding.alive.options}
            chosen={['yes']}
          />
          <RibbonButton type="submit">{t.adding.send}</RibbonButton>
        </FormColumn>
      </Dialog>
      <Notice>{sent ? nothingSaved : undefined}</Notice>
    </>
  );
}
