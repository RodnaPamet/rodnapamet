import { TWO_WORDS, type FileType } from '@rodnapamet/domain';
import { flagPage, pdfOf } from './pdf.ts';

/**
 * Three files that nobody has sent. The picture is 64 points high and 48 wide, red above and blue below. As from a
 * telephone it lies on its side in the file, which also names a device and a place. libheif 1.23 made it for us
 * from a drawing of ours.
 */
const PICTURE = Buffer.from(
  [
    'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAA55tZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAA',
    'ADRpbG9jAAAAAERAAAIAAQAAAAADwgABAAAAAAAAAEMAAgAAAAAEBQABAAAAAAAAAQ4AAAA4aWluZgAAAAAAAgAAABVpbmZlAgAA',
    'AAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAAA5waXRtAAAAAAABAAAC3WlwcnAAAAK8aXBjbwAAAHNodmNDAQNwAAAA',
    'kAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQAnQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbq',
    '5Ka5sCAAAAMDIAAAAwAhYgABAAZEAcFzwIkAAAHsY29scnByb2YAAAHgbGNtcwQgAABtbnRyUkdCIFhZWiAH4gADABQACQAOAB1h',
    'Y3NwTVNGVAAAAABzYXdzY3RybAAAAAAAAAAAAAAAAAAA9tYAAQAAAADTLWhhbmR56b9WWj4BtoMjhVVG90+qAAAAAAAAAAAAAAAA',
    'AAAAAAAAAAAAAAAAAAAAAAAAAApkZXNjAAAA/AAAACRjcHJ0AAABIAAAACJ3dHB0AAABRAAAABRjaGFkAAABWAAAACxyWFlaAAAB',
    'hAAAABRnWFlaAAABmAAAABRiWFlaAAABrAAAABRyVFJDAAABwAAAACBnVFJDAAABwAAAACBiVFJDAAABwAAAACBtbHVjAAAAAAAA',
    'AAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAYAAAAcAEMAQwAwAABYWVogAAAAAAAA9tYA',
    'AQAAAADTLXNmMzIAAAAAAAEMPwAABd3///MmAAAHkAAA/ZL///uh///9ogAAA9wAAMBxWFlaIAAAAAAAAG+gAAA48gAAA49YWVog',
    'AAAAAAAAYpYAALeJAAAY2lhZWiAAAAAAAAAkoAAAD4UAALbEcGFyYQAAAAAAAwAAAAJmaQAA8qcAAA1ZAAAT0AAAClsAAAAUaXNw',
    'ZQAAAAAAAABAAAAAQAAAAChjbGFwAAAAQAAAAAEAAAAwAAAAAQAAAAAAAAAC////8AAAAAIAAAAQcGl4aQAAAAADCAgIAAAACWly',
    'b3QDAAAAGWlwbWEAAAAAAAAAAQABBoECAwWEhgAAABppcmVmAAAAAAAAAA5jZHNjAAIAAQABAAABWW1kYXQAAAA/KAGvWOb06r//',
    '5zu//yo9IfYlF9f/4qvVf1E7T/xhJUktQaE4Q6hTWRX0Af9f0hC0gX7pJM8cI4fw3erswaIUAAAAAElJKgAIAAAACAAPAQIACAAA',
    'AH4AAAASAQMAAQAAAAYAAAAaAQUAAQAAAG4AAAAbAQUAAQAAAHYAAAAoAQMAAQAAAAIAAAATAgMAAQAAAAEAAABphwQAAQAAAIYA',
    'AAAliAQAAQAAANQAAAAAAAAAOGMAAOgDAAA4YwAA6AMAAFRlbGVmb24ABgAAkAcABAAAADAyMTABkQcABAAAAAECAwAAoAcABAAA',
    'ADAxMDABoAMAAQAAAP//AAACoAQAAQAAAEAAAAADoAQAAQAAADAAAAAAAAAAAgABAAIAAgAAAE4AAAACAAUAAwAAAPIAAAAAAAAA',
    'KgAAAAEAAAAoAAAAAQAAAAAAAAABAAAA',
  ].join(''),
  'base64',
);

const RATE = 8000;

/** Half a second that gets louder, in the simplest kind of file there is. */
function recording(): Buffer {
  const samples = Int16Array.from({ length: RATE / 2 }, (_, place) =>
    Math.round(Math.sin(place / 3) * 4 * place),
  );
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples.byteLength, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  // Plain samples, one voice, 16 bits each.
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([head, Buffer.from(samples.buffer)]);
}

/** Red above and blue below, as the picture is. */
const PAGE = flagPage({ width: 48, height: 64 }, '0.8 0 0', '0 0 0.8');

/** Two words in black on white. We have drawn them with letters of the DejaVu fonts, 420 by 90 points. */
const WORDS = Buffer.from(
  [
    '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',
    'eQAAAAAA',
  ].join(''),
  'base64',
);

/** "Здравейте, казвам се Мария." The program espeak-ng has said it for us. */
const VOICE = Buffer.from(
  [
    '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',
    'GBoWFRYcFRcUFBMQFQ8QEg8VFBMJCAgICAgICAgICAgICAhIuExnrplKHPJkZ+zNUY9dA7xItpHcnUOlnAVbJSSsv3GfoBvjNbpF0r1R',
    'QkitpWQURKOX9rC2OocgR+tKAVad4ROh0osZSzxIuF4lBVDQ05VTI4RUKX4JKIETaahUCxBItyX84hrru9TIc4L9O3NghxBFfibNuFj6',
    'gEi1l+yXiFs5cu73hbN9Qvzu2Jv0h8BIrkJ5jTZY4mPxyhtemyimU/glCtFIq9KWPV7nchs/a0VHypCwQK83+6E4SLCg90x4PP8APe+x',
    'txp96Bmx1/NvTn48It4YwEixCedYlgay1I0HEaN9v4wPDiswQEi3dwC+P4sRQ0vK55lUREH7bNkJYHaASLavu/6S59GI1AYsu+rJiFza',
    'T3BItTVxTwSz8CceeNLudBlXZQLpqkizfXknVZALGMK/7q7/rBwDQVBIsdn/2LzqyPNP4lWv1h6ISLFnr2NSbQIDtAiEfm19ShfQnMTg',
    'SAYoQAS58aINock4J3l4SCjAwR1NEgU2zEarnyeFykgJc+er1vNJRcECnjJ21BPQVEgItqTFJdIa405GBAX3QEgItqTFJekvu+xC8i9P',
    'TQu/8pXfcEgItqTFI1byDxcZNBEadnGgY+4dSAi7GXe8fLslNTi4UMoo/WML4EgIr3In4UTqUEgIr3nIyVfASAivecjJV8BICK95yMlX',
    'wEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nI',
    'yVfASAivecjJV8A=',
  ].join(''),
  'base64',
);

/** What somebody who reads well finds in it. */
export const READABLE = { bytes: WORDS, says: TWO_WORDS } as const;

/** Three seconds in which somebody speaks. The voice is made up, so nobody has to understand every word of it. */
export const AUDIBLE = { bytes: VOICE, seconds: 3 } as const;

/** With them the worker finds out whether its own programs work. */
export const SAMPLES: readonly { readonly type: FileType; readonly bytes: Buffer }[] = [
  { type: 'image/heic', bytes: PICTURE },
  { type: 'audio/wav', bytes: recording() },
  { type: 'application/pdf', bytes: pdfOf([PAGE]) },
];
