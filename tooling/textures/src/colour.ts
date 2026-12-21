export type Colour = readonly [red: number, green: number, blue: number];

type Stop = readonly [share: number, colour: Colour];

/** Colours at given shares, from 0 to 1 in rising order. Between them the colours blend. */
export type Ramp = readonly [Stop, ...Stop[]];

export function colourAt(ramp: Ramp, share: number): Colour {
  let [low, from] = ramp[0];
  for (const [high, to] of ramp) {
    if (share <= high) {
      const part = high === low ? 0 : (share - low) / (high - low);
      const blend = (channel: 0 | 1 | 2) => from[channel] + (to[channel] - from[channel]) * part;
      return [blend(0), blend(1), blend(2)];
    }
    [low, from] = [high, to];
  }
  return from;
}

/**
 * Replaces each value by its place in the order, from 0 to 1. Through a ramp this gives a chosen
 * share of the image to each colour, whatever the shape of the values.
 */
export function ranks(values: Float32Array): Float32Array {
  const order = Array.from(values, (value, index) => ({ value, index }));
  order.sort((a, b) => a.value - b.value);
  const result = new Float32Array(values.length);
  const last = Math.max(1, values.length - 1);
  for (const [place, { index }] of order.entries()) result[index] = place / last;
  return result;
}
