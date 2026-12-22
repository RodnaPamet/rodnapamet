// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { accessibilityProblems } from './accessibility.ts';

it('is silent about good markup', async () => {
  const { container } = render(<button type="button">Напред</button>);
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('says what is wrong and where', async () => {
  const { container } = render(<button type="button" />);
  expect(await accessibilityProblems(container)).toEqual([
    'button-name: Buttons must have discernible text: <button type="button"></button>',
  ]);
});

it('expects a whole page to have its text inside landmarks', async () => {
  render(<p>Самотен ред</p>);
  expect(await accessibilityProblems(document.documentElement)).toContainEqual(
    expect.stringMatching(/^region: /u),
  );
});
