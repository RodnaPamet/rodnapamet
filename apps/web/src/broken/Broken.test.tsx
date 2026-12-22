// @vitest-environment jsdom
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorPage from '../../app/[locale]/error.tsx';
import GlobalError from '../../app/global-error.tsx';
import { Broken } from './Broken.tsx';

const at = vi.hoisted(() => ({ locale: undefined as string | undefined }));
vi.mock('next/navigation', () => ({ useParams: () => at }));

const SECRET = 'the password of the database is wrong';
const fault = Object.assign(new Error(SECRET), { digest: '1908571' });

const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const wayBack = () => screen.getByRole('link').getAttribute('href');

beforeEach(() => {
  at.locale = undefined;
});

describe('a page that failed', () => {
  it.each([
    ['bg', 'Нещо се счупи', '/'],
    ['en', 'Something broke', '/en'],
    // The language is a part of the address, and that may be the very thing that failed.
    ['de', 'Нещо се счупи', '/'],
    [undefined, 'Нещо се счупи', '/'],
  ])('says so in the language of the address: %s', (locale, text, back) => {
    at.locale = locale;
    render(<ErrorPage error={fault} />);
    expect(title()).toBe(text);
    expect(wayBack()).toBe(back);
  });

  it('gives the number under which we find the fault, and not the fault itself', () => {
    render(<ErrorPage error={fault} />);
    const { textContent } = screen.getByRole('main');
    expect(textContent).toContain('1908571');
    expect(textContent).not.toContain(SECRET);
  });

  it('speaks of no number when there is none', () => {
    render(<Broken locale="en" error={{}} />);
    expect(screen.queryByText(/number/u)).toBeNull();
  });

  it('is loaded again from the start on demand', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    render(<Broken locale="en" error={fault} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('puts no obstacle in the way of anybody', async () => {
    document.title = 'РоднаПамет';
    document.documentElement.lang = 'bg';
    render(<ErrorPage error={fault} />);
    expect(await accessibilityProblems(document.documentElement)).toEqual([]);
  });
});

it('speaks both languages when nobody knows the right one', () => {
  const html = renderToStaticMarkup(<GlobalError error={fault} />);
  expect(html).toMatch(/^<html lang="bg"/u);
  expect(html.indexOf('Нещо се счупи')).toBeGreaterThan(0);
  expect(html.indexOf('Something broke')).toBeGreaterThan(html.indexOf('Нещо се счупи'));
});
