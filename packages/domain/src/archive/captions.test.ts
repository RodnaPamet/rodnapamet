import { describe, expect, it } from 'vitest';
import { speechFrom } from './captions.ts';

const SUBRIP = `1
00:00:01,200 --> 00:00:04,000
Родена съм

2
00:00:04,100 --> 00:00:07,900
в <i>Ковачевица</i>.

3
00:00:08,000 --> 00:00:12,000
{\\an8}Там живееха и дедите ми
по бащина линия.
`;

describe('speechFrom', () => {
  it('makes lines of what stands in SubRip', () => {
    const text = '0:01 Родена съм в Ковачевица.\n0:08 Там живееха и дедите ми по бащина линия.';
    expect(speechFrom(SUBRIP)).toBe(text);
    expect(speechFrom(SUBRIP.replaceAll('\n', '\r\n'))).toBe(text);
  });

  it("makes lines of what stands in WebVTT, and says nobody's name", () => {
    const file = `WEBVTT - Разговор

NOTE Записано на 3 май

STYLE
::cue { color: gold }

начало
00:05.000 --> 00:09.000 align:start
<v.loud Ганка>Билки &amp; песни</v>

00:09.000 --> 00:11.000
<v Ганка>от нашия край.</v>

00:11.000 --> 00:12.000
<v Мария>А кои&nbsp;билки?

01:00:12.000 --> 01:00:14.000
<v Ганка>

01:00:20.000 --> 01:00:24.000
<v Ганка>Мащерка
`;
    expect(speechFrom(file)).toBe(
      '0:05 Билки & песни от нашия край.\n0:11 – А кои билки?\n1:00:20 – Мащерка',
    );
  });

  it('begins a new line after twenty seconds, and puts what overlaps in order', () => {
    const at = (second: number, text: string) =>
      `00:00:${String(second).padStart(2, '0')}.000 --> 00:01:00.000\n${text}`;
    expect(
      speechFrom([at(25, 'четири'), at(0, 'едно'), at(19, 'две'), at(20, 'три')].join('\n\n')),
    ).toBe('0:00 едно две\n0:20 три четири');
  });

  it('knows by the dashes that two people speak', () => {
    const file =
      '00:01.000 --> 00:04.000\n- Как си?\n- Добре съм,\n\n00:04.000 --> 00:05.000\nа ти?';
    expect(speechFrom(file)).toBe('0:01 – Как си?\n0:01 – Добре съм, а ти?');
  });

  it('takes every way in which a time, a voice and a sign are written', () => {
    const file = [
      '101:02:03,5-->101:02:04,500',
      '<v.first.loud   Баба> Билки &lt;бели&gt; </v>',
      '<v.first.loud Дядо>- &quot;Роза-мара&quot; <b> </b>',
    ].join('\r');
    expect(speechFrom(file)).toBe('101:02:03 Билки <бели>\n101:02:03 – "Роза-мара"');
  });

  it.each([
    ['a mark without an end', 'Билки <v Ганка', 'Билки'],
    ['an end without an end', 'Билки </v', 'Билки'],
    ['a mark inside a mark', 'Билки <<b>script>', 'Билки script>'],
    ['a mark that only comes together when another one goes', '<{\\an8}v Ганка', ''],
  ])('leaves out %s', (_, said, left) => {
    const file = `00:01.000 --> 00:02.000\n${said}\nи песни`;
    expect(speechFrom(file)).toBe(['0:01', left, 'и песни'].filter(Boolean).join(' '));
  });

  it.each(['за деца < 7 години', 'обичам ги <3', 'двама <и никой друг'])(
    'keeps a sign that begins no mark: "%s"',
    (said) => {
      expect(speechFrom(`00:01.000 --> 00:02.000\n${said}`)).toBe(`0:01 ${said}`);
    },
  );

  it.each(['Тя каза: „Ела!“', 'Тя каза (тихо.)', 'Защо?', 'И тогава…'])(
    'begins a new line after "%s"',
    (said) => {
      const file = `00:01.000 --> 00:02.000\n${said}\n\n00:02.000 --> 00:03.000\nДа.`;
      expect(speechFrom(file)).toBe(`0:01 ${said}\n0:02 Да.`);
    },
  );

  it('takes any other text as it is', () => {
    expect(speechFrom('0:10  Родена съм тук.\r\n\r\n\r\n\r\nДа &amp; не. ')).toBe(
      '0:10 Родена съм тук.\n\nДа &amp; не.',
    );
    expect(speechFrom('')).toBe('');
  });

  it('leaves out what no file of subtitles should have', () => {
    expect(speechFrom('сега --> после\nНищо.')).toBe('');
  });
});
