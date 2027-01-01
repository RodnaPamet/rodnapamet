const two = (number: number): string => String(number).padStart(2, '0');

/** A place in a recording as everybody writes it: 75 is "1:15", and 3725 is "1:02:05". */
export function clockOf(second: number): string {
  const whole = Math.max(0, Math.floor(second));
  const [hours, minutes, seconds] = [
    Math.floor(whole / 3600),
    Math.floor(whole / 60) % 60,
    whole % 60,
  ];
  return hours > 0
    ? `${String(hours)}:${two(minutes)}:${two(seconds)}`
    : `${String(minutes)}:${two(seconds)}`;
}
