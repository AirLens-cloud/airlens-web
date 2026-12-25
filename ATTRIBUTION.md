# Data Sources & Attribution

`NOTICE` promises this file. It covers **data and bundled assets** — the code's
license is AGPL-3.0-or-later, in `LICENSE`.

## The authoritative list is the running site, not this file

Which upstreams actually reach a given surface changes as the pipeline changes,
and a hand-maintained list here would drift out of date without anything
failing. The live catalogue is `/data-sources` on the running site
(`src/pages/DataSources.tsx`), rendered from the published catalogue rather than
from a constant. **Read that for what is in use today.** This file exists to
name licenses and required attribution statements, which do not drift.

## Live measurement and model data

This app does not call upstream providers directly. It reads snapshots
published by the AirLens pipeline to the Hugging Face dataset
[`Robeedau/airlens-live`](https://huggingface.co/datasets/Robeedau/airlens-live)
(`src/lib/config/dataSources.ts`). Attribution therefore passes through to the
providers behind those snapshots:

| Source | License | Required attribution |
|---|---|---|
| [AirKorea](https://www.airkorea.or.kr) of the Korea Environment Corporation (한국환경공단 에어코리아), through OpenAQ: every ground reading that the site shows | KOGL Type 3 (공공누리 제3유형). The [data portal](https://www.data.go.kr/data/15073861/openapi.do) says "공공저작물 : 출처표시, 변경금지 (제 3유형)": name the source, change nothing | The [guide of the ministry](https://www.mcst.go.kr/kor/s_open/kogl/koglType.jsp?pTab=03) asks for the source or the holder of the rights, and online for a link to its site ("온라인에서 출처 웹사이트에 대한 하이퍼링크를 제공하는 것이 가능한 경우에는 링크를 제공하여야 합니다"). Its example, for whoever wants a full sentence: "본 저작물은 'OOO(기관명)'에서 'OO년' 작성하여 공공누리 제O유형으로 개방한 '저작물명(작성자:OOO)'을 이용하였으며, 해당 저작물은 'OOO(기관명), OOO(누리집 주소)'에서 무료로 내려받으실 수 있습니다." This site names AirKorea next to its readings, and links to it on `/trust`. What we compute from them (the estimates at the stations, the forecast range) is ours, and never shown as a reading of AirKorea. |
| [OpenAQ](https://openaq.org) | None of its own for the data: [the terms of each source](https://docs.openaq.org/about/citation) apply | Data from OpenAQ, named next to the source it came from. |
| [Sensor.Community](https://sensor.community) | ODbL 1.0 | Data from Sensor.Community contributors. |
| [Open-Meteo](https://open-meteo.com) | CC BY 4.0 | Data from Open-Meteo.com. |
| [CAMS (Copernicus Atmosphere Monitoring Service)](https://atmosphere.copernicus.eu) | CC BY 4.0 | **"Generated using Copernicus Atmosphere Monitoring Service information 2026."** The wording is specified by the licence, not optional — reproduce it verbatim wherever CAMS-derived forecasts are shown. |
| [NOAA GEFS-Aerosols](https://www.emc.ncep.noaa.gov/emc/pages/numerical_forecast_systems/gefs.php) | Public Domain (U.S. Government work) | NOAA/NCEP GEFS-Aerosols. |
| [NOAA GFS](https://www.emc.ncep.noaa.gov/emc/pages/numerical_forecast_systems/gfs.php) | Public Domain (U.S. Government work) | NOAA/NCEP GFS. |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov) | Public Domain (U.S. Government work) | NASA LANCE FIRMS. |

**Open-Meteo's free tier is non-commercial.** A commercial deployment of this
software needs a paid Open-Meteo subscription — that obligation travels with the
code, not just with this deployment.

## Geographic data committed to this repository

| File | Source | License | Required attribution |
|---|---|---|---|
| `src/next/map/lands.json` | The file below, with lines as fine as a pixel of that picture (0.088°), and without Antarctica and the smallest islands | As the file below | Made with Natural Earth. |
| `src/next/countries/borders.ts` | Which countries lie next to each other, measured on the 1:50m map units of [Natural Earth](https://www.naturalearthdata.com) | Public Domain | Made with Natural Earth. |
| `public/data/countries-50m.json` | [world-atlas](https://github.com/topojson/world-atlas), derived from [Natural Earth](https://www.naturalearthdata.com) | ISC (world-atlas) over public-domain Natural Earth | Made with Natural Earth. |
| `public/geo/seoul-districts.json` | KOSTAT (Statistics Korea) 2013 census administrative-division geodata, via [southkorea/seoul-maps](https://github.com/southkorea/seoul-maps) | Apache-2.0 per that repo's README (no separate `LICENSE`/`NOTICE` file exists upstream to reproduce) | Confirmed by matching the 25-feature set, `base_year: "2013"`, and `code`/`name`/`name_eng`/`base_year` property schema against the repo's KOSTAT-2013 municipality layer (simplified via MapShaper, per its README). The file already self-documents this as a GeoJSON foreign member — see its top-level `attribution` key — since it was first committed (`apps/landing-lab` history, 2026-07-15). Statistics Korea's own SGIS portal page for this dataset did not surface separate terms-of-use or 공공누리(KOGL) markings on inspection; nothing found narrows the permissive Apache-2.0 terms carried by the intermediate repo. |

**Yearly averages committed to this repository**

| File | Source | License | Required attribution |
|---|---|---|---|
| `src/next/countries/averages.json` | Yearly PM2.5 by country, weighted by population, 1998 to 2025: the country table of [SatPM V5.GL.07.02](https://www.satpm.org/satpm-v5-gl-07-02), by the Atmospheric Composition Analysis Group at Washington University in St. Louis. `scripts/country-averages.mjs` takes 170 countries and that one column out of it. The values are unchanged | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | van Donkelaar, A., et al. (2021), Monthly Global Estimates of Fine Particulate Matter and Their Uncertainty, *Environmental Science & Technology*, [doi:10.1021/acs.est.1c05309](https://doi.org/10.1021/acs.est.1c05309). The screens name the edition and link to its page, which asks for this paper |

**Bundled textures**

| File | Source | License | Required attribution |
|---|---|---|---|
| `public/textures/earth-bump.png` | NASA Earth Observatory, *Blue Marble: Next Generation — Topography* (GEBCO_08 Grid elevation, imagery by Jesse Allen) | Public Domain (U.S. Government work) | Confirmed by pixel-correlating this file (r ≈ 1.0000) against `gebco_08_rev_elev_5400x2700.jpg` in the AirLens pipeline's local texture cache, which matches NASA's published filename and description for this image. NASA imagery credit: Jesse Allen, NASA Earth Observatory, using GEBCO data from the British Oceanographic Data Centre. |
| `public/textures/earth-land-mask.png` | [Solar System Scope](https://www.solarsystemscope.com/textures/) — inverted from their `8k_earth_specular_map` | CC BY 4.0 | Textures by Solar System Scope (solarsystemscope.com), CC BY 4.0. Source and licence were stated in the commit that introduced the mask (`fix(globe): replace incomplete country-mask with Solar System Scope land mask`); confirmed by near-perfect inverse pixel correlation (r ≈ −0.99999996) against the specular map, and independently by fetching Solar System Scope's own licence page. |
| `src/next/map/{ground,piece}.webp` | NASA Earth Observatory, *Blue Marble: Next Generation* (August 2004), with shaded relief and the sea floor, reduced to 4096 × 2048. The piece is cut from that, around Italy | Public Domain (U.S. Government work) | NASA Blue Marble. The map screen names it. |
| `public/textures/earth-night-2k.jpg` | NASA Black Marble 2016 (city lights) | Public Domain (U.S. Government work) | NASA Black Marble 2016. Already credited in code (`src/lib/config/globe-presets.ts:99`) — listed here so the table matches what ships. |

**AI-made scenes**

Made by AirLens on 2026-12-23. They show no real place, and a screen that uses
one says so next to it (DESIGN.md §9-1).

| File | Made with | License of the tools |
|---|---|---|
| `src/next/scene/pictures/{hills,plain}.webp`, and the films they are the first frame of (`hills-*.mp4` and `plain-*.mp4` on `media.airlens.cloud`) | FLUX.2 [klein] 4B, then Wan2.2 I2V-A14B with Wan2.2-Lightning, enlarged with Real-ESRGAN general-x4v3 | Apache-2.0; Real-ESRGAN BSD-3-Clause |
| `src/next/scene/pictures/{hills,plain}-depth.webp` | Distances estimated from the scenes with Depth Anything V2 Small | Apache-2.0 |
| `src/next/home/pictures/{hills,plain}-cells.webp`, `{hills,plain}-far.webp` | Cut from the scenes above, then averaged into 24 × 9 squares, or blurred more and more from left to right | As the scenes |
| `src/next/stories/pictures/smoke.webp`, and the film it is the first frame of (`smoke-*.mp4` on `media.airlens.cloud`) | As the scenes above | As the scenes |
| `src/next/stories/pictures/smoke-flow.webp` | Where in the smoke scene there is smoke, by how even its first frame is there | As the scenes |
| `src/next/home/pictures/desk.webp` | A room made with the tools of the scenes, with the hills outside its window | Apache-2.0; Real-ESRGAN BSD-3-Clause |
| `src/next/story/pictures/{room,curtain}.webp` | The same room, taken apart: the curtain is a picture of its own, the panes are cut out, and the wall goes on to the right | As the room |

**Footage**

The landscapes of Seoul and Tokyo are footage from [Pexels](https://www.pexels.com/license/).
Its [terms](https://www.pexels.com/terms-of-service/) let a site show footage and change it,
but not "distribute the Content … on a Standalone basis", and a copy that is only cropped or
resized still counts as that. So none of it is in this public repository: the site loads it
from a storage of our own, `media.airlens.cloud`. `src/next/scene/pictures.ts` and
`src/next/home/Sources.tsx` name the files. Credit is not asked for. We give it next to the picture and at the foot of the page.

| Files on `media.airlens.cloud` | Shows | Filmed by | Changed by us |
|---|---|---|---|
| `seoul-*` | Jongmyo and Bukhansan, Seoul | FREE VIDEO HAPPY, [31758221](https://www.pexels.com/video/31758221/) | Cut to ten seconds that go round, the lower edge cut off, the sky continued upwards |
| `tokyo-*` | The skyline of Tokyo | yuki kiki, [35462656](https://www.pexels.com/video/35462656/) | Cut to ten seconds that go round |

The distances in both were estimated with Depth Anything V2 Small (Apache-2.0). Their squares
and blurred pictures are made as those of the scenes above.

## Fonts bundled and redistributed

All under the SIL Open Font License 1.1, which permits redistribution as part of
this application. OFL §1 requires the copyright notice **and the full licence**
to ship with every copy, so each directory carries both — a link would have been
enough while this repository was private and is not enough now that publishing it
constitutes redistribution:

| Family | Copyright | Files |
|---|---|---|
| Crimson Pro (variable, Latin subset) | Copyright 2018 The Crimson Pro Project Authors | `public/fonts/crimson-pro/{LICENSE.md,OFL.txt}` |
| Overused Grotesk (subset) | Copyright (c) 2023-2025, Bao Nguyen/RandomMaerks | `public/fonts/observatory/{LICENSE.md,OFL.txt}` |
| Wanted Sans 1.0.3 (variable, as released) | Copyright 2024 The Wanted Sans Project Authors; Copyright (c) 2024 Wanted Lab, Inc., with Reserved Font Name Wanted Sans Variable | `public/fonts/wanted-sans/{LICENSE.md,OFL.txt}` |

Crimson Pro and Overused Grotesk are shipped as **subsets**, i.e. Modified
Versions under the OFL. Neither upstream copyright line carries a Reserved Font
Name clause (checked 2026-09-04), so neither has to be renamed — the answer
differs per family, so re-check before subsetting a new one. Wanted Sans is the
opposite case: its name is reserved, so its official files are shipped unchanged
and must not be cut or converted under that name.

## Assets whose provenance is not yet recorded

Honest gap rather than a silent one. `earth-bump.png`, `earth-land-mask.png`,
`earth-night-2k.jpg`, and `seoul-districts.json` were verified (2026-09-05) and
moved into the tables above. One remains unresolved:

- **`public/icons.svg`** — *Unresolved.* Four of its six symbols
  (`bluesky-icon`, `discord-icon`, `github-icon`, `x-icon`) are recognizable
  official brand marks used in the standard "link to our socials" convention
  — a trademark-usage question, not an attribution-license one, and not
  pursued further here. The other two (`documentation-icon`, `social-icon`,
  generic outline icons in a shared purple-stroke style) have no identifiable
  source: no git commit message, no reference anywhere in `src/` (the file
  appears unused — confirmed by grep — and a same-day design-audit doc already
  flags it for consolidation into a new icon sheet), and it was not carried
  over from the private monorepo this project was ported from. It may
  be originally authored for this repo; that could not be confirmed either.

## What is deliberately *not* claimed here

Satellite aerosol retrieval (NASA MAIAC AOD) exists in the AirLens pipeline but
carries **no weight in the serving grid** this app renders, so it is not listed
above as a source of what you see. Listing an input that contributes nothing
would be attribution theatre.
