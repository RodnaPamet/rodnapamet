# Colours, sizes and textures

The values are in [`packages/ui/src/tokens.ts`](../../packages/ui/src/tokens.ts). `pnpm tokens` writes
them as CSS variables. This page says where they come from: the style sheets of www.rodnapamet.bg on
21 December 2026. Where we changed something on purpose, see [deviations.md](deviations.md).

| Token                                  | On today's site                                                          |
| -------------------------------------- | ------------------------------------------------------------------------ |
| `heading`                              | `H2`, gold `#fce896` with the shadow `4px 4px 4px #000`                  |
| `red`, `gold`                          | Buttons: `#d20c07` with a 2px `#daa520` edge. The same gold frames films |
| `redCloth`, `greenCloth`               | Average colour of `redbuttonback.png` and `greenbuttonback.png`          |
| `paper`, `paperLight`, `paperDark`     | Middle, lightest and darkest text areas of `paperback.jpg`               |
| `mapFill`, `mapBorder`                 | The region map as it appears on parchment                                |
| `TEXT_SIZE.headingRed`, `headingGreen` | 32pt on 42pt, and 22pt on 32pt                                           |
| `TEXT_SIZE.lead`, `menu`               | `h3` and `h4` 21px, menu links 20px                                      |
| `SPACE.section`, `gutter`              | `.container` padding 20pt 10px                                           |
| `SPACE.page`, `film`, `map`            | 1024px, 640px and 600px                                                  |
| `BREAKPOINT`                           | 768, 992 and 1200px                                                      |
| `FONT`                                 | Alegreya for text, Ponomar for headings                                  |

## Textures

Drawn by `pnpm textures`. Sizes are those on the page; the files are twice as large.

| File                         | Size           | Used for                                   |
| ---------------------------- | -------------- | ------------------------------------------ |
| `red-cloth`, `green-cloth`   | 540x88, 540x94 | Header and heading stripes                 |
| `red-bottom`, `green-bottom` | 540x19, 540x30 | Zigzag below a stripe, with its shadow     |
| `red-top`, `green-top`       | 540x14         | Zigzag above a stripe                      |
| `paper-sheet`                | Whole window   | The parchment behind everything            |
| `paper-grain`                | 160x160        | Its rough surface, repeated over the sheet |
