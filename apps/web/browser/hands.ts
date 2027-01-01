import { expect, type Locator, type Page } from '@playwright/test';

/** How somebody gets on: with nothing but a keyboard, or with a finger. */
export interface Hand {
  readonly goTo: (field: Locator) => Promise<void>;
  readonly press: (what: Locator) => Promise<void>;
  readonly choose: (radio: Locator) => Promise<void>;
}

/** More steps than any page of ours has from its beginning to its end. */
const MANY = 150;

export function onKeyboard(page: Page): Hand {
  const isAt = (what: Locator) => what.evaluate((one) => one === document.activeElement);
  const reach = async (isThere: () => Promise<boolean>) => {
    for (let steps = 0; !(await isThere()); steps += 1) {
      expect(steps, 'steps with the tabulator').toBeLessThan(MANY);
      await page.keyboard.press('Tab');
    }
  };
  const goTo = async (what: Locator) => {
    // Fields wait until the page can send. Nobody steps through it again and again until then.
    await expect(what).toBeEnabled();
    await reach(() => isAt(what));
  };
  return {
    goTo,
    press: async (what) => {
      await goTo(what);
      await page.keyboard.press('Enter');
    },
    choose: async (radio) => {
      await expect(radio).toBeVisible();
      const name = await radio.getAttribute('name');
      await reach(() =>
        page.evaluate((name) => document.activeElement?.getAttribute('name') === name, name),
      );
      while (!(await isAt(radio))) await page.keyboard.press('ArrowDown');
      if (!(await radio.isChecked())) await page.keyboard.press('Space');
    },
  };
}

export const onPhone: Hand = {
  goTo: (field) => field.tap(),
  press: (what) => what.tap(),
  choose: (radio) => radio.tap(),
};
