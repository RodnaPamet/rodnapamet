import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toLatin } from './latin.ts';
import { soundOf, soundsOf } from './sound.ts';

describe('soundOf', () => {
  it.each([
    ['Горна Джумая', 'gornadzhumaia'],
    ['Gorna-Dzhumaya', 'gornadzhumaia'],
    ['Gorna Djumaia', 'gornadzhumaia'],
    ['ГОРНА ДЖУМАЯ', 'gornadzhumaia'],
    ['Горня Бѣла рѣчка', 'gorniabialarechka'],
    ['Търново', 'tarnovo'],
    ['Tŭrnovo', 'tarnovo'],
    ['Turnovo', 'turnovo'],
    ['София', 'sofia'],
    ['Šumen', 'shumen'],
    ['Žeravna', 'zheravna'],
    ['Čirpan', 'chirpan'],
    ['Lovech', 'lovech'],
    ['Lovetch', 'lovech'],
    ['Dupnica', 'dupnitsa'],
    ['Dupnitza', 'dupnitsa'],
    ['Khaskovo', 'haskovo'],
    ['Roussé', 'ruse'],
    ['Widin', 'vidin'],
    ['Ортакьой', 'ortakioi'],
    ['Ortak’oy', 'ortakioi'],
    ['Ортакой', 'ortakioi'],
    ['Ортакюй', 'ortakioi'],
    ['Койнаре', 'koinare'],
    ['Кой  –  нике', 'kioinike'],
  ])('%s sounds like %s in Bulgarian', (name, sound) => {
    expect(soundOf(name, 'bg')).toBe(sound);
  });

  it.each([
    ['Eski Zağra', 'Ески Загра'],
    ['Yukarı Cuma', 'Юкари Джума'],
    ['İnebeyli', 'Инебейли'],
    ['ISIRGANLI', 'Ъсърганли'],
    ['Ortaköy', 'Ортакьой'],
    ['Ömer', 'Омер'],
    ['Gümüşçü', 'Гюмюшчю'],
    ['Kırcaali', 'Кърджали'],
    ['Paşmaklı', 'Пашмакли'],
    ['Karaağaç', 'Карагач'],
  ])('the Turkish %s sounds like %s', (turkish, bulgarian) => {
    expect(soundOf(turkish, 'tr')).toBe(soundOf(bulgarian, 'bg'));
  });

  it.each([
    ['Στενήμαχος', 'Стенимахос'],
    ['Φιλιππούπολις', 'Филипуполис'],
    ['Άνω Τζουμαγιά', 'Ано Джумагиа'],
    ['Μπάλτσικ', 'Балцик'],
    ['Ντέβιν', 'Девин'],
    ['Σούμεν', 'Сумен'],
    ['Γκόρνα Αγγελική', 'Горна Агелики'],
    ['Αιδοίνι', 'Едини'],
    ['Εύξεινος', 'Евксинос'],
    ['Θεοδώρα Ψυχή', 'Теодора Психи'],
    ['ΖΑΒΆΛΑ', 'Завала'],
  ])('the Greek %s sounds like %s', (greek, bulgarian) => {
    expect(soundOf(greek, 'el')).toBe(soundOf(bulgarian, 'bg'));
  });

  it.each([
    ['Bazargic', 'Базарджик'],
    ['Balcic', 'Балчик'],
    ['Curtbunar', 'Куртбунар'],
    ['Ciucurchioi', 'Чукуркьой'],
    ['Giurgelia Ghelengic', 'Джурджелия Геленджик'],
    ['Șabla', 'Шабла'],
    ['Constanța', 'Констанца'],
    ['Acadânlar', 'Акадънлар'],
    ['Călărași', 'Къларъши'],
    ['Beala Reka', 'Бяла река'],
  ])('the Romanian %s sounds like %s', (romanian, bulgarian) => {
    expect(soundOf(romanian, 'ro')).toBe(soundOf(bulgarian, 'bg'));
  });

  it('is the same for a Bulgarian name and for its official Latin spelling', async () => {
    const name = fc
      .array(fc.constantFrom(...'абвгдежзийклмнопрстуфхцчшщъьюя'), { minLength: 1, maxLength: 12 })
      .map((letters) => letters.join(''));
    await fc.assert(
      fc.property(name, (word) => {
        expect(soundOf(toLatin(word), 'bg')).toBe(soundOf(word, 'bg'));
      }),
    );
  });
});

describe('soundsOf', () => {
  it('reads Cyrillic and Greek letters in one way', () => {
    expect(soundsOf('Ески Джумая')).toEqual(['eskidzhumaia']);
    expect(soundsOf('Στενήμαχος')).toEqual(['stenimahos']);
  });

  it('reads Latin letters in every language that has them', () => {
    expect(soundsOf('Eski Cuma')).toEqual(['eskitsuma', 'eskidzhuma', 'eskikuma']);
    expect(soundsOf('Plovdiv')).toEqual(['plovdiv']);
  });

  it('hears nothing in signs and figures', () => {
    expect(soundsOf(' - 12 !')).toEqual([]);
    expect(soundsOf('')).toEqual([]);
  });
});
