/**
 * What rules alone cannot say about the spelling before 1945.
 *
 * The letter ѣ is read "я" when it is stressed and the next syllable is hard, otherwise "е": бѣлъ is
 * бял, but бѣли is бели. Spelling does not show the stress, so roots that change are listed here.
 * Every other ѣ becomes "е".
 */

/** Roots in which ѣ becomes "я" before a hard syllable. */
export const CHANGING_ROOTS = [
  'блѣск',
  'брѣг',
  'бѣг',
  'бѣл',
  'бѣс',
  'видѣл',
  'всѣк',
  'вѣнк',
  'вѣр',
  'вѣтър',
  'голѣм',
  'грѣх',
  'дѣд',
  'желѣз',
  'живѣл',
  'завѣс',
  'звѣр',
  'имѣл',
  'колѣн',
  'лѣв',
  'лѣт',
  'млѣк',
  'мѣн',
  'мѣрк',
  'мѣст',
  'невѣст',
  'обѣд',
  'отдѣл',
  'прѣк',
  'прѣсн',
  'рѣдк',
  'свѣт',
  'смѣл',
  'смѣх',
  'смѣт',
  'снѣг',
  'сѣд',
  'сѣнк',
  'сѣно',
  'тѣл',
  'тѣсн',
  'тѣх',
  'умѣл',
  'хлѣб',
  'цвѣт',
  'цѣл',
  'цѣр',
] as const;

/** Roots in which ѣ is always "я". */
export const STEADY_ROOTS = ['нѣка', 'нѣко', 'нѣкъ', 'нѣма', 'трѣбва'] as const;

/**
 * Words and beginnings of words with a spelling of their own. "*" stands for any ending, which then
 * follows the rules. The first match wins.
 */
export const EXCEPTIONS: Readonly<Record<string, string>> = {
  видѣ: 'видя',
  'вѣроя*': 'вероя',
  'вѣроизп*': 'вероизп',
  дѣлъ: 'дял',
  живѣ: 'живя',
  кѫтъ: 'кът',
  лѣта: 'лета',
  лѣтата: 'летата',
  мѣста: 'места',
  мѣстата: 'местата',
  мѣстна: 'местна',
  мѣстната: 'местната',
  мѣстно: 'местно',
  'мѣстност*': 'местност',
  нѣмъ: 'ням',
  'праздн*': 'празн',
  прѫтъ: 'прът',
  'свѣтл*': 'светл',
  'свѣтъл*': 'светъл',
  'снѣгова*': 'снегова',
  срѣда: 'сряда',
  'сърдц*': 'сърц',
  тѣла: 'тела',
  тѣлата: 'телата',
  'цѣлув*': 'целув',
};
