// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { Alert, FormColumn, RibbonButton, TextField } from './Form.tsx';
import { Footer } from './Footer.tsx';
import { Lead, Parchment } from './Parchment.tsx';
import { PhotoSection } from './PhotoSection.tsx';
import { ToolLink } from './ReadingTools.tsx';
import { Stripe } from './Stripe.tsx';
import { VideoFrame } from './VideoFrame.tsx';

const classes = (element: Element | null) => element?.className.split(/\s+/u) ?? [];

describe('every state can be used without seeing it', () => {
  it.each<[string, ReactElement]>([
    ['Stripe, empty', <Stripe tone="green" key="_" />],
    ['Stripe, title', <Stripe tone="red" level={1} key="_" children="Верую" />],
    ['Stripe, heading', <Stripe tone="red" id="About" key="_" children="Верую" />],
    ['Parchment', <Parchment key="_" children={<Lead>Дума</Lead>} />],
    ['PhotoSection', <PhotoSection backdrop={<img src="/a.webp" alt="" />} key="_" />],
    ['VideoFrame', <VideoFrame label="Филм" src="/a.mp4" key="_" />],
    ['TextField', <TextField label="Име" name="name" key="_" />],
    ['TextField, hint', <TextField label="Име" hint="Както в паспорта" key="_" />],
    ['TextField, error', <TextField label="Име" error="Напишете име" key="_" />],
    ['FormColumn', <FormColumn key="_" children={<RibbonButton>Напред</RibbonButton>} />],
    ['Alert, note', <Alert key="_" children="Скоро" />],
    ['Alert, success', <Alert tone="success" key="_" children="Записано" />],
    ['Alert, error', <Alert tone="error" key="_" children="Няма връзка" />],
    [
      'Footer',
      <Footer label="Още" links={[{ href: '/#Video', text: 'Сборник' }]} key="_">
        Родна Памет
      </Footer>,
    ],
    ['ToolLink', <ToolLink href="/en" language="en" key="_" children="English" />],
  ])('%s', async (_, part) => {
    const { container } = render(part);
    expect(await accessibilityProblems(container)).toEqual([]);
  });
});

describe('Stripe', () => {
  it('is a heading that links can lead to', () => {
    const { container } = render(
      <Stripe tone="red" id="About">
        Верую
      </Stripe>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Верую' })).toBeTruthy();
    expect(container.firstElementChild?.id).toBe('About');
  });

  it('is the title of a page at level 1', () => {
    render(
      <Stripe tone="red" level={1}>
        Верую
      </Stripe>,
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Верую');
  });

  it('is no heading when it is empty', () => {
    render(<Stripe tone="green" />);
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('shows its colour, and room for the header only on titles', () => {
    const { container, rerender } = render(<Stripe tone="green" />);
    const plain = classes(container.firstElementChild);
    rerender(<Stripe tone="red" />);
    expect(classes(container.firstElementChild)).not.toEqual(plain);
    rerender(<Stripe tone="green" level={1} />);
    expect(classes(container.firstElementChild)).toHaveLength(plain.length + 1);
  });
});

describe('Parchment', () => {
  it('fills the screen only when asked', () => {
    const { container, rerender } = render(<Parchment>Дума</Parchment>);
    const plain = classes(container.firstElementChild);
    rerender(<Parchment tall>Дума</Parchment>);
    expect(classes(container.firstElementChild)).not.toEqual(plain);
  });

  it('has two weights of text', () => {
    render(
      <>
        <Lead>лека</Lead>
        <Lead strong>силна</Lead>
      </>,
    );
    expect(screen.getByText('лека').className).not.toBe(screen.getByText('силна').className);
  });
});

describe('VideoFrame', () => {
  it('has controls and a name, and loads only the beginning', () => {
    render(<VideoFrame label="Филм за РоднаПамет" poster="/p.webp" />);
    const video = screen.getByLabelText<HTMLVideoElement>('Филм за РоднаПамет');
    expect(video.controls).toBe(true);
    expect(video.preload).toBe('metadata');
    expect(video.getAttribute('poster')).toBe('/p.webp');
  });
});

describe('TextField', () => {
  it('is found by its label and passes on what an input needs', () => {
    render(<TextField label="Е-майл" type="email" name="email" autoComplete="username" required />);
    const input = screen.getByLabelText<HTMLInputElement>('Е-майл');
    expect([input.type, input.name, input.autocomplete, input.required]).toEqual([
      'email',
      'email',
      'username',
      true,
    ]);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('reads out the hint and the error with the field', () => {
    render(<TextField label="Име" hint="Собствено и фамилно" error="Напишете име" />);
    const input = screen.getByLabelText('Име');
    const notes = input.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(notes.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'Собствено и фамилно',
      'Напишете име',
    ]);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('FormColumn', () => {
  it('can be switched off as a whole', () => {
    render(
      <FormColumn disabled aria-label="Вход">
        <TextField label="Име" />
        <RibbonButton type="submit">Напред</RibbonButton>
      </FormColumn>,
    );
    expect(screen.getByLabelText('Име').matches(':disabled')).toBe(true);
    expect(screen.getByRole('button').matches(':disabled')).toBe(true);
  });

  it('is on by default, and its buttons send only when told to', () => {
    render(
      <FormColumn>
        <RibbonButton>Още</RibbonButton>
      </FormColumn>,
    );
    const button = screen.getByRole<HTMLButtonElement>('button');
    expect(button.matches(':disabled')).toBe(false);
    expect(button.type).toBe('button');
  });
});

describe('Alert', () => {
  it('interrupts only for errors', () => {
    render(
      <>
        <Alert>Скоро</Alert>
        <Alert tone="error">Няма връзка</Alert>
      </>,
    );
    expect(screen.getByRole('status').textContent).toBe('Скоро');
    expect(screen.getByRole('alert').textContent).toBe('Няма връзка');
  });
});

describe('ToolLink', () => {
  it('says its language, so that it is read out properly', () => {
    render(
      <ToolLink href="/en" language="en">
        English
      </ToolLink>,
    );
    const link = screen.getByRole('link', { name: 'English' });
    expect([link.lang, link.getAttribute('hreflang')]).toEqual(['en', 'en']);
  });
});
