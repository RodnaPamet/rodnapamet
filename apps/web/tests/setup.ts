import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import type { Messages } from '../src/i18n/messages.ts';

afterEach(cleanup);

/** The server half of next-intl runs only inside Next. This stands in for it, with our own settings. */
vi.mock('next-intl/server', async () => {
  const { createTranslator } = await import('next-intl');
  const settings = async () => (await import('../src/i18n/request.ts')).default({} as never);
  return {
    getRequestConfig: (read: unknown) => read,
    getLocale: async () => (await settings()).locale,
    getTranslations: async (namespace?: 'home') => {
      const { locale, messages } = await settings();
      // Without a name it gives all texts, which the types here can not say.
      const part = { namespace } as { namespace: 'home' };
      return createTranslator({ locale, messages: messages as Messages, ...part });
    },
  };
});
