---
inclusion: always
---
# Project structure

```
layover/
  index.html            App shell, loads src/main.ts
  src/
    main.ts             Entry point, hash router (#volunteer, #org)
    lib/                Pure logic, no DOM or network (risk, ranking, slots, coverage, escape, route-pins, route-selection, pin-spread), shared types in types.ts
    views/              Volunteer and Organization view rendering (org: gaps-section, org-routes-section, people-section, surge-draw, people-demo; volunteer: volunteer-view, route-map-panel, routes-section, passes-section)
    components/         Reusable UI pieces (departures board row, boarding pass, risk badge, route-row, sheet (bottom sheet with three heights), gap-row, org-slot-line, slot-editor, surge-line, person-row)
    map/                Leaflet setup and layers
    api/                Overpass, weather and slot sources (fetch and source loaders)
    store/              Browser storage (localStorage with memory fallback): claim store, person store, slot store (`layover.slots.v1`), roster store (`layover.roster.v1`)
    config/             City and risk overlay config (for example the Chicago lakefront overlay)
    data/               Labelled sample data (hotspots, routes.ts, sample-claims.ts, building extracts, replay nights)
    styles/             CSS (navy and amber tokens, 44px control sizes; the volunteer stage, sheet and map pin rules sit in components.css)
  tools/                Scripts run with vite-node (data builds, calibration)
  tests/                Vitest and fast-check tests, mirroring src/lib
  docs/                 research.md (evidence table), kiro-log.md (build journal)
  .kiro/
    steering/           product.md, tech.md, structure.md, research.md, git.md, kiro-journal.md, ux.md
    specs/              Requirements, design, tasks
```

## Rules
- Dependencies point inward: views and components may import from `lib`; `lib` imports nothing from the rest of `src`.
- One module per concern in `src/lib`, with a matching file in `tests/`.
- `src/store/` may touch `localStorage` and `window` events but never the network. It imports types and rules from `lib`; `lib` never imports from `store`.
- Keep `docs/kiro-log.md` current after each task or significant change.
