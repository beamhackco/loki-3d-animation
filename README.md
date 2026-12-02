# Loki

A personal fan piece. Loki, Doctor Doom and their logos belong to Marvel and Disney; the rival's artwork was supplied by the owner of this project. The title is a hand-drawn recreation of a title image supplied by the owner of this project. The Avengers: Doomsday title artwork (`artwork/doomsday-title.png` and `artwork/doomsday-title-hd.png`) was supplied by the owner of this project. The three witches are cut from a poster supplied by the owner of this project (`artwork/witches-poster.png`).

A scroll-driven, real-time 3D scene built with Next.js, React Three Fiber and custom GLSL. Nothing in the scene is video or an imported model: the figure, the cables, the fog and the light are all procedural. The rival is sculpted the same way, with the supplied artwork (`public/rival-art.webp`) projected onto it from the front.

```
npm install
npm run dev      # http://localhost:3210
npm run preview  # production build in Cloudflare's local runtime, http://localhost:3212
```

## Deploy to Cloudflare Pages

The build is a static export: `npm run build` writes plain files to `out/`. There is no server code and no environment variables.

**From this computer.** The first run opens a browser to sign in to Cloudflare, and asks to create the project.

```
npx wrangler@4 login
npm run deploy
```

**From GitHub.** In the Cloudflare dashboard, create a Pages project from the repository with these settings:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `out` |
| Root directory | leave empty |

The Node version comes from `.node-version`. The project name is in `wrangler.toml`, caching is in `public/_headers`, and unknown addresses get `src/app/not-found.tsx`.

## How it matches the reference

- **Space.** Everything is authored in pixels of the reference's first frame and unprojected at a chosen depth (`src/lib/space.ts`), so it lands on the same pixel at shot time 0. The figure is traced separately, in pixels of the still reference image (`src/lib/characterGeometry.ts`).
- **Camera.** The dolly is a table measured from the footage, used directly as a GSAP ease (`src/hooks/useSceneAnimation.ts`). Scroll is the clock: one viewport of scroll is one second of the reference. `BRIEF.md` describes the scroll journey.
- **Color.** All fog and light pass through one ramp sampled from the still reference image (`ramp()` in `src/shaders/common.ts`).

## Where things live

| To change | Edit |
| --- | --- |
| Show Loki, or let scroll drive the film (both currently off: the page holds still on the rival) | `src/lib/stage.ts` |
| Title, the film title at the end, waypoint links | `src/components/WebsiteUI.tsx` |
| Film title at the end (Avengers: Doomsday), a 3D model traced from `artwork/doomsday-title.png` with the full-size artwork projected onto it | Letter shapes in traced-image pixels, and where the artwork lands on them (`TITLE_ART`): `src/lib/titleGeometry.ts`. Surface, bevel light, glint, halo: `src/shaders/titleShader.ts`. Size, place in the frame, arrival, tilt: `src/components/DoomsdayTitle.tsx` |
| The three witches behind the rival: outlines, masks | Traced in poster pixels: `src/lib/witchOutlines.ts`; sculpted from them in `src/lib/witchGeometry.ts` |
| The witches' look: projected poster, rim light, hems fading into the mist | `src/shaders/witchShader.ts` |
| Where the witches stand, on wide and tall screens | `PLACES` in `src/components/Witches.tsx` |
| The witches' texture | Cut from `artwork/witches-poster.png` by `node --experimental-strip-types scripts/witches-art.mts`, which writes `public/witches-art.webp`. Re-run it after changing an outline |
| Title texture | `artwork/doomsday-title-hd.png`, cropped to `public/doomsday-art.webp` (x 168, y 92, 1600 x 808). If the artwork changes size or position, re-register it and update `TITLE_ART` |
| Title artwork | `artwork/loki-title.svg`, then export it at 1764 x 544 with transparency to `public/loki-title.webp` |
| Scroll length and waypoint positions | `src/lib/scrollFilm.ts` |
| Cable arrangement, pulse timing | `src/lib/tendrilPaths.ts` |
| Figure: horns, head, coat, arms, hands | `src/lib/characterGeometry.ts` |
| Rival at the end: hood, mask, armor, cloak; where he stands | `src/lib/rivalGeometry.ts` |
| Rival's look and motion: projected artwork, green rim light, steel glints, red eyes, wind, breath | `src/shaders/rivalShader.ts`, head turn and artwork loading in `src/components/Rival.tsx` |
| Light shafts, mist, halo | `src/shaders/fogShader.ts`, layers in `src/components/AtmosphericFog.tsx` |
| Energy look | `src/shaders/energyShader.ts`, `src/shaders/tendrilShader.ts` |
| What happens at each scroll position | `buildFilm()` in `src/hooks/useSceneAnimation.ts` |
| Device tiers | `src/hooks/useResponsiveQuality.ts` |

## Query parameters for development

- `?shot=2.5` freezes the film at that second, for comparing with the reference.
- `?quality=high|medium|low` forces a tier.
- `?nowebgl` shows the still fallback.

`public/fallback.webp` is a frame of the live scene. After visual changes, capture a new one at `?shot=1.25`. `public/fallback-rival.webp` is the still used while Loki is switched off: the rival's final frame with the title.
