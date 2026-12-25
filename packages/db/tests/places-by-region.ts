/**
 * How many municipalities, towns and villages each region had on 31 December 2025, as the National
 * Statistical Institute published it. It counts the two monasteries with the villages.
 * https://www.nsi.bg/press-release/administrativno-teritorialno-i-teritorialno-delenie-na-republika-balgariya-9010
 */
export const COUNTED: Readonly<Record<string, readonly [number, number, number]>> = {
  Благоевград: [14, 13, 261],
  Бургас: [13, 20, 229],
  Варна: [12, 11, 148],
  'Велико Търново': [10, 14, 322],
  Видин: [11, 7, 133],
  Враца: [10, 8, 115],
  Габрово: [4, 5, 344],
  Добрич: [8, 6, 209],
  Кърджали: [7, 5, 463],
  Кюстендил: [9, 7, 175],
  Ловеч: [8, 8, 102],
  Монтана: [11, 8, 122],
  Пазарджик: [12, 13, 105],
  Перник: [6, 6, 165],
  Плевен: [11, 14, 109],
  Пловдив: [18, 18, 194],
  Разград: [7, 6, 97],
  Русе: [8, 9, 74],
  Силистра: [7, 5, 113],
  Сливен: [4, 6, 104],
  Смолян: [10, 8, 232],
  София: [22, 18, 266],
  'София (столица)': [1, 4, 34],
  'Стара Загора': [11, 11, 195],
  Търговище: [5, 5, 189],
  Хасково: [11, 10, 251],
  Шумен: [10, 8, 143],
  Ямбол: [5, 4, 105],
};
