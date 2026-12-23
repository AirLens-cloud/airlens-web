# public/geo — data snapshot provenance

2026-08-26 AirLens-platform `apps/landing-lab` mirror 베이크 스냅샷 (baked assets,
already-synced state — `sync-assets.mjs` was not re-run for this copy).
1 file (`geo/seoul-districts.json`). 나머지 8개
(`pm25.bin/.meta.json`, `wind.json`, `fires.json`, `earth-topo.json`,
`earth-points-{low,medium}.bin`, `shap-seoul.json`)는 2026-10 /landing 제거와
함께 삭제했고, 도시 찾기가 읽던 50개 도시 목록(`mirror/data/tft.json`)은 2026-12
실시간 예보 목록(`src/lib/cityCatalog.ts`)으로 바꾸며 삭제했다(git 이력에 남아 있다).
