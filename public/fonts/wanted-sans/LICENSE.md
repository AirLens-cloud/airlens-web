# Wanted Sans (every redesigned screen, `src/next`)

The official web font of Wanted Sans 1.0.3, unchanged:
https://github.com/wanteddev/wanted-sans/releases/tag/v1.0.3

| File | Family | Axis | License |
|---|---|---|---|
| `WantedSansVariable.css`, `woff2/*.woff2` (92 pieces) | Wanted Sans Variable | wght 400–1000 | SIL Open Font License 1.1 — `OFL.txt` |

The pieces are cut by Wanted Lab, and the stylesheet tells the browser which
characters each one holds, so a page downloads only the pieces it uses: about
43 KB for an English screen, 330–364 KB for a Korean article (measured
2026-12-23).

## Copyright and full licence text

> Copyright 2024 The Wanted Sans Project Authors
> (https://github.com/wanteddev/wanted-sans)

> Copyright (c) 2024 Wanted Lab, Inc., with Reserved Font Name Wanted Sans Variable.

The first line is from `OFL.txt`, the second from the stylesheet's header.

**Reserved Font Name: yes.** A changed copy may not be called "Wanted Sans
Variable". Cutting our own subset, renaming a family or converting a file makes
a changed copy, so these files stay exactly as released. To save bytes, change
which pieces are preloaded (`index.html`) and when the stylesheet comes
(`src/next/lib/letters.ts`), not the pieces.
