import type { SettlementKind } from '@rodnapamet/domain';

/** What we know better than Wikidata. Each line corrects one thing that we saw in the made list. */
export interface OurCorrections {
  /** Numbers that are no place of ours, each with the reason. */
  readonly leftOut: Readonly<Record<string, string>>;
  readonly names: Readonly<Record<string, string>>;
  readonly kinds: Readonly<Record<string, Extract<SettlementKind, 'town' | 'village'>>>;
  /** Latitude and longitude, from GeoNames. */
  readonly points: Readonly<Record<string, readonly [number, number]>>;
  /** Words that Wikidata has for a name of the place and that are none. */
  readonly mistakes: Readonly<Record<string, readonly string[]>>;
  /** Bulgarian names that Wikidata does not know, from GeoNames. */
  readonly moreNames: Readonly<Record<string, readonly string[]>>;
}

export const OUR_CORRECTIONS: OurCorrections = {
  leftOut: {
    Q173591: 'Арад lies north of the Mureș, outside the Banat',
    Q820729: 'Шомошкеш lies north of the Mureș, outside the Banat',
    Q12102730: 'the commune of Стар Бешенов, whose village is Q768926',
    Q16897309: 'the district of Сюлейманпаша, which is the town of Родосто, Q182009',
    Q593737: 'Сестос is an ancient town',
  },
  names: {
    Q216248: 'Татладжак', // called 23 August today and Tatlageac before
    Q733631: 'Серпневе', // its last letter is a Latin one
  },
  kinds: {
    Q239124: 'town', // Босилеград is only "a settlement"
    Q364021: 'town', // Виза shares an entry with its district
    Q1003885: 'town', // Бунархисар as well
    Q3101885: 'village', // Изатовци
    Q3044844: 'village', // Белимбегово
    Q27940800: 'village', // Транупара
    Q3299032: 'village', // Горна Горица near Пустец is only "a border city"
    Q956963: 'village', // Дойран is only "a former town"
  },
  points: {
    Q2031787: [46.51118, 28.93423], // Богдановка, exchanged with Карабетовка
    Q2626826: [46.41386, 28.91509], // Карабетовка
    Q2667403: [45.67896, 28.57571], // Курчий had the point of Болбока
    Q3034216: [42.16419, 21.71175], // Долно Коняре near Куманово
    Q3085789: [41.41013, 21.36052], // Средорек near Долнени
    Q3090943: [42.06028, 22.14694], // Приковци had the point of Близанци
    Q3111349: [42.18167, 21.7275], // Горно Коняре near Куманово
    Q3135618: [41.18138, 21.82674], // Витолище had the point of Ново Лагово
  },
  mistakes: {
    // The district, or what comes from there.
    Q157246: ['Битолско'],
    Q689820: ['Дебърско'],
    Q156858: ['Стружко'],
    Q48814: ['Струмишко'],
    Q210296: ['Скечанско'],
    Q1014206: ['Софлийско'],
    Q1003885: ['Бунархисарско'],
    Q929022: ['Ениджевардарско'],
    Q3394711: ['Поройско'],
    Q12288913: ['Новоселско'],
    Q157061: ['Гевгелийско'],
    Q157058: ['Гостиварско'],
    Q158079: ['Кичевско'],
    Q214344: ['Кочанско'],
    Q157034: ['Крушевско'],
    Q162952: ['Пехчевско'],
    Q157032: ['Прилепско'],
    Q157024: ['Тетовско'],
    Q214655: ['Чорленско'],
    Q157050: ['Велешко', 'Вила Зора'],
    Q1899572: ['Община Вевчани'],
    // Half a name.
    Q3409187: ['Κάτω'],
    Q3555707: ['Νέοι'],
    // The Macedonian and Serbian names in Latin letters.
    Q751948: ['Bogdanci'],
    Q162019: ['Makedonska Kamenica'],
    Q201125: ['Zrenjanin'],
    // A slip of the pen.
    Q205432: ['Панцево'],
    // The Greek and Ukrainian names in the letters of English.
    Q12279231: ['Mesiano of Kilkis'],
    Q12281358: ['Ivira Serron'],
    Q12283705: ['Cheimarros Serron'],
    Q3405866: ['Chariessa Imathias'],
    Q21407390: ['Askyra Xanthis'],
    Q26271848: ['Poa Rodopis'],
    Q4326164: ['Novoholmske', 'Novokholmske'],
    Q4398816: ['Rosça', 'Roscha'],
    Q3622352: ['Kholmske'],
    Q1053477: ['Merkez Jupa'],
  },
  moreNames: {
    Q157246: ['Манастир'], // Битоля
  },
};
