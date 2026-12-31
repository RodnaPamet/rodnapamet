import { expect, it } from 'vitest';
import { WAVE_POINTS, waveOf } from './wave.ts';

const draw = (samples: readonly number[], step = 1) => {
  const wave = waveOf(step);
  wave.add(Int16Array.from(samples));
  return [...wave.draw()];
};

it('is as high as the recording is loud, measured by its loudest moment', () => {
  expect(draw([0, 50, -100, 25])).toEqual([0, 128, 255, 64]);
  expect(draw([-32_768, 16_384])).toEqual([255, 128]);
});

it('shows a silent recording as silence', () => {
  expect(draw([0, 0, 0])).toEqual([0, 0, 0]);
  expect(draw([])).toEqual([]);
});

it('takes the loudest of the samples that go into one peak', () => {
  expect(draw([1, 4, 2, 0, 2, 1], 3)).toEqual([255, 128]);
});

it('has no more points than fit, and hides no loud moment', () => {
  const samples = Array.from({ length: 10 * WAVE_POINTS }, () => 10);
  samples[3215] = 1000;
  const wave = draw(samples);
  expect(wave).toHaveLength(WAVE_POINTS);
  expect(wave.indexOf(255)).toBe(321);
  expect(wave.filter((height) => height === 3)).toHaveLength(WAVE_POINTS - 1);
});

it('does not mind in which pieces the recording comes', () => {
  const samples = Array.from({ length: 1000 }, (_, place) => (place * 37) % 501);
  const [whole, pieces] = [waveOf(7), waveOf(7)];
  whole.add(Int16Array.from(samples));
  for (let from = 0; from < samples.length; from += 13)
    pieces.add(Int16Array.from(samples.slice(from, from + 13)));
  expect(pieces.draw()).toEqual(whole.draw());
  expect(pieces.length()).toBe(1000);
});
