// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { BirthdayField, birthdayIn } from './BirthdayField.tsx';

const TEXTS = { label: 'Дата на раждане', day: 'Ден', month: 'Месец', year: 'Година' };

const show = (about: { hint?: string; error?: string } = {}) =>
  render(
    <form aria-label="За теб">
      <BirthdayField name="bornOn" language="bg" texts={TEXTS} {...about} />
    </form>,
  );
const fill = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const written = () => birthdayIn(new FormData(screen.getByRole('form')), 'bornOn');

describe('BirthdayField', () => {
  it('asks for three parts under one name', async () => {
    const { container } = show();
    const group = screen.getByRole('group', { name: 'Дата на раждане' });
    expect(group.hasAttribute('aria-describedby')).toBe(false);
    expect(group.querySelectorAll('input[required], select[required]')).toHaveLength(3);
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  it('reads out the hint and the error with the group', async () => {
    const { container } = show({ hint: 'Не я показваме', error: 'Провери я' });
    const notes = screen.getByRole('group').getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(notes.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'Не я показваме',
      'Провери я',
    ]);
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  it('names the months in the language of the page', () => {
    show();
    const months = Array.from(
      screen.getByLabelText('Месец').children,
      (month) => month.textContent,
    );
    expect(months).toHaveLength(13);
    expect([months[0], months[1], months[5]]).toEqual(['', 'януари', 'май']);
  });

  it.each([
    [['4', '5', '1961'], '1961-05-04'],
    [['24', '12', '1934'], '1934-12-24'],
    [['04', '1', '2001'], '2001-01-04'],
  ])('holds the day %j as %s', ([day = '', month = '', year = ''], expected) => {
    show();
    fill('Ден', day);
    fill('Месец', month);
    fill('Година', year);
    expect(written()).toBe(expected);
  });

  it('holds no day until all parts are there', () => {
    show();
    fill('Ден', '4');
    expect(written()).toBe('00-00-04');
  });
});
