# Third-Party Notices for Ticket Assets

This directory contains blank memorial ticket background templates and font assets used strictly for personal, non-commercial travel memory display on the blog's `/favorites/` page.

## Layout & Assets Source (`elpwc/simticket`)

- **Project**: [elpwc/simticket](https://github.com/elpwc/simticket) (`https://www.elpwc.com/simticket`) by うに (`elpwc`)
- **Usage Scope**: Personal, non-commercial railway hobby / memorial display only, in accordance with the author's disclaimer (`about/page.tsx`).
- **Blank Ticket Templates**:
  - `src/assets/ticket/blue-bg.png` (`1600×985`): Downscaled from `cr_mag_blue.png` (China Railway blue magnetic ticket stock with perspective CRH train artwork, diamond crosshatch security pattern, continuous `CR` micro-strip, rounded corners, and 4 outward trapezoidal die-cut tabs).
  - `src/assets/ticket/red-bg.png` (`1482×946`): Downscaled from `cr_red.png` (China Railway red soft-paper ticket core with 45° diagonal pink security hatching, embossed clouds, and hollow `CR 中国铁路` watermark; rendered with white margins and subtle gray outer border matching `Ver2022Drawer`).
  - `src/assets/ticket/jr-c-bg.png` (`1550×1050`): Downscaled from `jr_c.jpg` (JR Central / JR東海 85mm×57.5mm mint-green MARS magnetic ticket stock).

## Bundled & Package Fonts Used by the Ticket Renderer

- `src/assets/ticket/fonts/LXGWNeoZhiSong.woff2`: **LXGW Neo ZhiSong** (SIL Open Font License 1.1) — Songti ticket body, labels, notices, and bottom serial.
- `src/assets/ticket/fonts/NimbusRomNo9L-Regu.woff2`: **Nimbus Roman No9 L** (GNU GPL with font exception / URW++) — Station Pinyin serif typography.
- `src/assets/ticket/fonts/traincode.woff2`: China Railway train code serif font bundled with `elpwc/simticket`.
- `src/assets/ticket/fonts/simhei.woff2`: HeiTi station names, dates, times, fares, seat numbers, and masked ID digits bundled with `elpwc/simticket`.
- `src/assets/ticket/fonts/JF-Dot-Ayu20.woff2`: **JF Dot Ayu 20** (public domain / free Japanese bitmap font) — JR MARS thermal dot-matrix typography.
- `@fontsource/roboto-condensed`: **Roboto Condensed** (Apache License 2.0) — Top-left pre-printed red ticket serial (`A-Z` + `0-9` condensed numerals/letters).

> Disclaimer: Generated images are strictly personal travel souvenirs and are never intended for reimbursement, boarding, commercial, or unlawful use.
