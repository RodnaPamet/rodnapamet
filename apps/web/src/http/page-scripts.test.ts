import { expect, it } from 'vitest';
import { hashOf, scriptsOf } from './page-scripts.ts';

it('names a script as browsers do', () => {
  // The example in the standard "Content Security Policy".
  expect(hashOf("alert('Hello, world.');")).toBe(
    "'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='",
  );
});

it('allows the scripts that stand in the page, each once, and files of our own', () => {
  const page = `<head><script>one()</script><script async="" src="/_next/two.js"></script></head>
    <script id="three" type="text/javascript">three(
    )</script><script>one()</script>`;
  expect(scriptsOf(page)).toBe(
    ["script-src 'self'", hashOf('one()'), hashOf('three(\n    )')].join(' '),
  );
});

it('allows no script in a page that has none', () => {
  expect(scriptsOf('<p>Страница</p>')).toBe("script-src 'self'");
});
