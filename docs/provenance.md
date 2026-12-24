# Where files that we did not write come from

Every image, font, recording and dataset in this repository has one row here. Rule R15 fails for a
file without a row, a row without a file, and a licence marked "unknown". Files whose licence we do
not know stay out of this repository, because it is public.

The first cell is the path from the repository root, in backticks.

| File                                            | Source                                                                                              | Licence                                                      | Changes we made                                                  |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------- |
| `apps/web/app/apple-icon.png`                   | Put together by `tooling/textures` from our mark and cloth                                          | Own work, all rights reserved                                | None                                                             |
| `apps/web/app/icon.png`                         | Put together by `tooling/textures` from our mark                                                    | Own work, all rights reserved                                | None                                                             |
| `apps/web/src/shell/share.jpg`                  | Put together by `tooling/textures` from our logo and textures                                       | Own work, all rights reserved                                | None                                                             |
| `packages/core/data/common-passwords.json`      | [SecLists](https://github.com/danielmiessler/SecLists), `xato-net-10-million-passwords-1000000.txt` | MIT, text beside the file                                    | The first 5,000 that our own rules let through, in small letters |
| `packages/core/tests/data/webauthn.json`        | [Web Authentication, Level 3](https://www.w3.org/TR/2026/REC-webauthn-3-20260825/), section 16      | W3C Software and Document License 2023, text beside the file | Five of the examples, only what our code reads, as base64url     |
| `packages/ui/assets/brand/logo.webp`            | РоднаПамет, logo of www.rodnapamet.bg                                                               | Own work, all rights reserved                                | PNG to WebP                                                      |
| `packages/ui/assets/brand/mark-large.webp`      | РоднаПамет, mark from the icon of the first app                                                     | Own work, all rights reserved                                | PNG to WebP                                                      |
| `packages/ui/assets/brand/mark.webp`            | РоднаПамет, mark of www.rodnapamet.bg                                                               | Own work, all rights reserved                                | PNG to WebP                                                      |
| `packages/ui/assets/textures/green-bottom.webp` | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/green-cloth.webp`  | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/green-top.webp`    | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/paper-grain.webp`  | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/paper-sheet.webp`  | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/red-bottom.webp`   | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/red-cloth.webp`    | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/red-top.webp`      | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/stitch-edge.svg`   | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/assets/textures/stitch-star.svg`   | Drawn by `tooling/textures`                                                                         | Own work, all rights reserved                                | None                                                             |
| `packages/ui/data/regions.json`                 | [Natural Earth](https://www.naturalearthdata.com), admin 1, 1:10m                                   | Public domain                                                | Our 28 regions, simplified and projected                         |

## Files that come from packages

These are not in the repository, but the site serves them.

- `@fontsource-variable/alegreya`: Alegreya, by The Alegreya Project Authors, OFL-1.1.
- `@fontsource/ponomar`: Ponomar, by The Ponomar Project Authors, OFL-1.1.
