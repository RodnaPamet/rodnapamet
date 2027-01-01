// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { CARD, placeAt, type TreePerson } from '../tree-lines.ts';
import { Card, Cards, Frame } from './Cards.tsx';
import { Choices } from './Choices.tsx';
import { Dialog } from './Dialog.tsx';
import { FamilyTree } from './FamilyTree.tsx';
import { FileField, RibbonLink, SelectField, TextArea } from './Form.tsx';
import { Facts, Fold } from './Facts.tsx';
import { Invitation } from './Invitation.tsx';
import { Pager, Rows, Table } from './Lists.tsx';
import { Slip } from './Slip.tsx';
import { Loading } from './Loading.tsx';
import { Notice } from './Notice.tsx';
import { TextButton } from './TextButton.tsx';
import { Viewer } from './Viewer.tsx';
import { ToolButton, ToolGroup, Workbench } from './Workbench.tsx';

const people: readonly TreePerson[] = [
  { id: 'a', name: 'Стоян Примеров', about: '1891–1960', branch: 'father', at: placeAt(0, 0) },
  { id: 'b', name: 'Мара Измислева', about: '1895–1971', branch: 'mother', at: placeAt(1, 0) },
];
const families = [{ parents: ['a', 'b'], children: [] }];

const LABELS = {
  open: 'Виж',
  close: 'Затвори',
  back: 'Назад',
  on: 'Напред',
  closer: 'Отблизо',
  farther: 'По-далеч',
};
const album = (
  <Viewer
    labels={LABELS}
    pictures={[
      {
        title: 'Лице',
        small: <img src="/1s.webp" alt="" />,
        large: <img src="/1.webp" alt="Сватба" />,
        ratio: 1.5,
      },
      {
        title: 'Гръб',
        small: <img src="/2s.webp" alt="" />,
        large: <img src="/2.webp" alt="Надпис" />,
        ratio: 0.7,
      },
    ]}
  />
);

describe('every state can be used without seeing it', () => {
  it.each<[string, ReactElement]>([
    ['Frame', <Frame key="_" children={<img src="/a.webp" alt="Сватба" />} />],
    [
      'Frame, caption',
      <Frame caption="1932" key="_" children={<img src="/a.webp" alt="Сватба" />} />,
    ],
    [
      'Cards',
      <Cards label="Архив" key="_">
        <Card href="/1" title="Сватба" picture={<img src="/a.webp" alt="" />} />
        <Card href="/2" title="Зимата" kind="Разказ" tone="red">
          1954
        </Card>
      </Cards>,
    ],
    ['Slip', <Slip label="Моята част" links={[{ href: '/a', text: 'Архив' }]} here="/a" key="_" />],
    ['Facts', <Facts facts={[{ name: 'Година', value: '1932' }]} key="_" />],
    [
      'Fold',
      <Fold title="Влизания" key="_">
        Днес
      </Fold>,
    ],
    ['Rows', <Rows label="Села" rows={[{ href: '/1', name: 'Горно Примерово' }]} key="_" />],
    [
      'Table',
      <Table caption="Жители" head={['Година', 'Хора']} rows={[['1934', '812']]} key="_" />,
    ],
    [
      'Pager',
      <Pager label="Страници" where="1 от 2" on={{ href: '/2', text: 'Напред' }} key="_" />,
    ],
    ['Loading', <Loading label="Зарежда се" key="_" />],
    ['Invitation', <Invitation title="Още е празно" key="_" children="Бъдете първи." />],
    ['Notice', <Notice key="_" children="Записано" />],
    ['TextArea', <TextArea label="Разказ" key="_" />],
    ['SelectField', <SelectField label="Вид" key="_" children={<option>Снимка</option>} />],
    ['FileField', <FileField label="Снимка" hint="До 50 МБ" error="Файлът е празен" key="_" />],
    [
      'Choices',
      <Choices
        question="Кой да вижда?"
        name="who"
        options={[{ value: 'all', text: 'Всички' }]}
        key="_"
      />,
    ],
    ['RibbonLink', <RibbonLink href="/a" key="_" children="Добавете" />],
    ['Viewer', album],
    [
      'Dialog',
      <Dialog
        title="Премахване"
        closeLabel="Затвори"
        open
        onClose={vi.fn()}
        key="_"
        children="Сигурни ли сте?"
      />,
    ],
    [
      'Workbench',
      <Workbench
        key="_"
        toolsLabel="Инструменти"
        sideLabel="Избран човек"
        tools={<ToolGroup label="Размер" children={<ToolButton aria-pressed>100%</ToolButton>} />}
        side="Стоян Примеров"
      >
        <FamilyTree
          label="Дърво"
          people={people}
          families={families}
          chosen="a"
          onChoose={vi.fn()}
        />
      </Workbench>,
    ],
  ])('%s', async (_, part) => {
    const { container } = render(part);
    expect(await accessibilityProblems(container)).toEqual([]);
  });
});

describe('Card', () => {
  it('is one link with a short name, whatever else it shows', () => {
    render(
      <Cards label="Архив">
        <Card href="/1" title="Сватба" kind="Снимка">
          1932
        </Card>
      </Cards>,
    );
    expect(screen.getByRole('link', { name: 'Сватба' }).getAttribute('href')).toBe('/1');
  });

  it('shows cloth only where there is no picture', () => {
    const cloth = (part: ReactElement) =>
      render(part).container.querySelector('li > div')?.className.trim().split(/\s+/u).length;
    expect(cloth(<Card href="/1" title="Зимата" />)).toBe(2);
    expect(cloth(<Card href="/1" title="Сватба" picture={<img src="/a.webp" alt="" />} />)).toBe(1);
  });
});

describe('Slip', () => {
  it('says which part is open', () => {
    render(
      <Slip
        label="Село"
        here="/b"
        links={[
          { href: '/a', text: 'История' },
          { href: '/b', text: 'Архив' },
        ]}
      />,
    );
    expect(screen.getByRole('link', { current: 'page' }).textContent).toBe('Архив');
  });
});

describe('lists', () => {
  it('names each row and keeps what tells it apart out of the link', () => {
    render(
      <Rows
        label="Села"
        rows={[
          { href: '/1', name: 'Горно', about: 'Плевен', end: '12' },
          { href: '/2', name: 'Долно', below: <b>до реката</b> },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: 'Горно' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Долно' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'ГорноПлевен12',
      'Долнодо реката',
    ]);
  });

  it('gives a table named rows and columns, and a way to move it with the keyboard', () => {
    render(<Table caption="Жители" head={['Година', 'Хора']} rows={[['1934', '812']]} />);
    expect(screen.getByRole('columnheader', { name: 'Хора' })).toBeTruthy();
    expect(
      within(screen.getByRole('row', { name: '1934 812' })).getByRole('cell').textContent,
    ).toBe('812');
    expect(screen.getByRole('region', { name: 'Жители' }).tabIndex).toBe(0);
  });

  it('leads only where there are more pages', () => {
    const back = { href: '/1', text: 'Назад' };
    const { rerender } = render(<Pager label="Страници" where="2 от 2" back={back} />);
    expect(screen.getAllByRole('link').map(({ textContent }) => textContent)).toEqual(['Назад']);
    rerender(<Pager label="Страници" where="1 от 1" />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('Notice', () => {
  it('keeps its place while there is no news, so that screen readers notice the next', () => {
    const { rerender } = render(<Notice />);
    const place = screen.getByRole('status');
    expect(place.textContent).toBe('');
    rerender(<Notice action={<ToolButton>Върни</ToolButton>}>Премахнато</Notice>);
    expect(screen.getByRole('status')).toBe(place);
    expect(screen.getByRole('button', { name: 'Върни' })).toBeTruthy();
  });
});

describe('Choices', () => {
  const options = [
    { value: 'all', text: 'Всички', hint: 'И хора без профил' },
    { value: 'kin', text: 'Само роднини' },
  ];

  it('lets one answer be chosen, or several', async () => {
    const { rerender } = render(
      <Choices question="Кой да вижда?" name="who" options={options} chosen={['all']} />,
    );
    const [all, kin] = screen.getAllByRole<HTMLInputElement>('radio');
    expect([all?.checked, kin?.checked]).toEqual([true, false]);
    await userEvent.click(screen.getByLabelText('Само роднини'));
    expect([all?.checked, kin?.checked]).toEqual([false, true]);
    rerender(<Choices question="Кой да вижда?" name="who" options={options} several />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  });

  it('can be a question that nobody passes over', async () => {
    render(
      <form>
        <Choices question="Кой да вижда?" name="who" options={options} required />
      </form>,
    );
    const isReady = () => document.querySelector('form')?.checkValidity();
    expect(isReady()).toBe(false);
    await userEvent.click(screen.getByLabelText('Само роднини'));
    expect(isReady()).toBe(true);
  });
});

it('TextButton does something here, and sends a form only when it is told to', async () => {
  const send = vi.fn<(event: { preventDefault: () => void }) => void>((event) => {
    event.preventDefault();
  });
  render(
    <form onSubmit={send}>
      <TextButton>Повече</TextButton>
      <TextButton type="submit">Пратете</TextButton>
    </form>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Повече' }));
  expect(send).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Пратете' }));
  expect(send).toHaveBeenCalledOnce();
});

describe('Dialog', () => {
  function Question({ onClose }: { readonly onClose: () => void }) {
    const [open, setOpen] = useState(true);
    return (
      <Dialog
        title="Премахване"
        closeLabel="Затвори"
        open={open}
        onClose={() => {
          setOpen(false);
          onClose();
        }}
      >
        <p>Сигурни ли сте?</p>
      </Dialog>
    );
  }

  it('is there only while it is open', () => {
    const show = (open: boolean) => (
      <Dialog title="Премахване" closeLabel="Затвори" open={open} onClose={vi.fn()}>
        Сигурни ли сте?
      </Dialog>
    );
    const { rerender } = render(show(false));
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(show(true));
    expect(screen.getByRole('dialog', { name: 'Премахване' })).toBeTruthy();
    rerender(show(false));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes with its button and by pressing beside it, not by pressing in it', async () => {
    const onClose = vi.fn();
    const { unmount } = render(<Question onClose={onClose} />);
    await userEvent.click(screen.getByText('Сигурни ли сте?'));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Затвори' }));
    expect(onClose).toHaveBeenCalledOnce();
    unmount();
    render(<Question onClose={onClose} />);
    await userEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Viewer', () => {
  const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
  const opened = async () => {
    render(album);
    await userEvent.click(button('Виж: Лице'));
  };

  it('loads the large picture only when somebody looks', async () => {
    render(album);
    expect(document.querySelector('img[src="/1.webp"]')).toBeNull();
    await userEvent.click(button('Виж: Лице'));
    expect(screen.getByRole('dialog', { name: 'Лице' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Сватба' })).toBeTruthy();
    await userEvent.click(button('Затвори'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('goes on and back, and stops at both ends', async () => {
    await opened();
    await userEvent.click(button('Назад'));
    expect(screen.getByRole('dialog', { name: 'Лице' })).toBeTruthy();
    await userEvent.click(button('Напред'));
    expect(screen.getByRole('img').getAttribute('alt')).toBe('Надпис');
    await userEvent.click(button('Напред'));
    expect(screen.getByRole('dialog', { name: 'Гръб' })).toBeTruthy();
    await userEvent.click(button('Назад'));
    expect(screen.getByRole('img').getAttribute('alt')).toBe('Сватба');
  });
});

describe('FamilyTree', () => {
  it('shows who is chosen and tells when somebody else is', async () => {
    const onChoose = vi.fn();
    render(
      <FamilyTree
        label="Дърво"
        people={people}
        families={families}
        chosen="a"
        onChoose={onChoose}
      />,
    );
    expect(screen.getByRole('button', { pressed: true }).textContent).toContain('Стоян');
    await userEvent.click(screen.getByRole('button', { name: /Мара/u }));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith('b');
  });

  it('brings whoever is chosen into the window', () => {
    const size = (name: 'clientWidth' | 'clientHeight', value: number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(value);
    size('clientWidth', 300);
    size('clientHeight', 400);
    const tree = (chosen?: string) => (
      <FamilyTree
        label="Дърво"
        people={people.map((person) => ({ ...person, at: { ...person.at } }))}
        families={families}
        {...(chosen !== undefined && { chosen })}
        onChoose={vi.fn()}
      />
    );
    const { rerender } = render(tree());
    const sheet = screen.getByRole('region', { name: 'Дърво' });
    expect(sheet.scrollLeft).toBe(0);
    rerender(tree('b'));
    const { x } = placeAt(1, 0);
    expect(sheet.scrollLeft).toBe(x + CARD.width / 2 - 150);
    expect(sheet.scrollTop).toBe(0);

    // Somebody looks elsewhere while the page draws the same people again.
    sheet.scrollLeft = 7;
    rerender(tree('b'));
    expect(sheet.scrollLeft).toBe(7);
    vi.restoreAllMocks();
  });

  it('takes less room when it is drawn smaller', () => {
    const plane = (scale: number) =>
      render(
        <FamilyTree
          label="Дърво"
          people={people}
          families={families}
          onChoose={vi.fn()}
          scale={scale}
        />,
      ).container.querySelector<HTMLElement>('[role=region] > div')?.style.width ?? '';
    expect(Number.parseFloat(plane(0.5))).toBe(Number.parseFloat(plane(1)) / 2);
  });
});
