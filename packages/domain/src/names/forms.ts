export type Sex = 'female' | 'male';

/** Endings of family names, as men and as women carry them. Other names stay the same. */
const ENDINGS = [
  ['ски', 'ска'],
  ['цки', 'цка'],
  ['ов', 'ова'],
  ['ев', 'ева'],
  ['ин', 'ина'],
] as const;

/** The form of a family name for this person: Петров and Петрова, Рилски and Рилска. */
export function familyNameFor(masculine: string, sex: Sex): string {
  if (sex === 'male') return masculine;
  const ending = ENDINGS.find(([men]) => masculine.endsWith(men));
  return ending ? masculine.slice(0, -ending[0].length) + ending[1] : masculine;
}

/** Names whose stem changes in a way that no rule predicts. */
const IRREGULAR = new Map([
  ['Петър', 'Петров'],
  ['Димитър', 'Димитров'],
  ['Александър', 'Александров'],
  ['Васил', 'Василев'],
  ['Михаил', 'Михайлов'],
  ['Добри', 'Добрев'],
]);

const HARD_STEM = /[бвгджзклмнпрстфхцчшщ]$/u;

/**
 * The father's name, made from his given name: Иван gives Иванов and Иванова. This is the usual
 * form; a family may use another, so it is only ever a suggestion.
 */
export function patronymicOf(father: string, sex: Sex): string {
  return familyNameFor(IRREGULAR.get(father) ?? regularPatronymic(father), sex);
}

function regularPatronymic(father: string): string {
  if (father.endsWith('ьо')) return `${father.slice(0, -2)}ев`; // Кольо, Колев
  if (father.endsWith('ия')) return `${father.slice(0, -1)}ев`; // Илия
  if (/[ао]$/u.test(father)) return `${father.slice(0, -1)}ов`; // Никола, Христо
  if (father.endsWith('й')) return `${father.slice(0, -1)}ев`; // Андрей, Андреев
  return HARD_STEM.test(father) ? `${father}ов` : `${father}ев`; // Стоян and Георги
}
