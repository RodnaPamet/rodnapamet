/** Next.js calls this once when a server starts, and not while the site is built. */
export async function register() {
  // Next.js also compiles this file for servers without Node. The condition keeps our code out there.
  if (process.env['NEXT_RUNTIME'] === 'nodejs') {
    const { checkStorage } = await import('./src/server/settings.ts');
    checkStorage();
    const { startMeasuring } = await import('./src/server/measure.ts');
    startMeasuring();
  }
}
