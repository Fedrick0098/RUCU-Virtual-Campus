# RUCU Virtual Campus

An independent student-built 3D walkthrough of the Ruaha Catholic University (RUCU)
compound in Iringa, Tanzania — modelled from footage recorded on campus.

Not an official RUCU website. See [Project identity](#project-identity).

## What is in the scene

Every building in the 3D scene corresponds to something visible in the source footage.

| Location | Modelled from |
| --- | --- |
| Main gate & boundary wall | Dirt-road approach, brick wall with decorative lattice blocks |
| Central plaza | Interlocking red/grey brick paving, trimmed hedges, mature trees |
| Academic block | Tall cream building with balcony bands and blue glazing |
| Red-brick classrooms | Single storey, exposed brick, white window frames, green metal roof |
| Office block | Cream walls, red corrugated roof, louvre windows, block-paved car park |
| Sports pavilion | Blue roof on yellow posts, painted court, blue kerb |
| Water tower | Steel legs and tank on the eastern side |
| Library, labs, cafeteria | Simple blocks positioned from the walk-through |

Layout is **approximate**. Building positions have not been surveyed against an
official campus plan, and the site says so.

## Features

- First-person walkthrough with collision against buildings and the boundary wall
- Framerate-independent movement, normalised diagonals (see `src/controls.js`)
- Eight quick-destination teleports that also orient the camera correctly
- Seven photo hotspots in the 3D scene — tap one to see the real photograph
- Photograph gallery and four short video clips from the original footage
- Touch support: drag to look, on-screen joystick to walk
- `?view=plan` URL flag for an overhead layout view

## Project structure

```
index.html          page structure and content
src/campus.js       the 3D campus (buildings, terrain, vegetation, hotspots)
src/controls.js     first-person camera, collision, keyboard/touch input
src/ui.js           gallery lightbox, video modal, hotspots, tabs
src/style.css       styling
public/media/       web-optimised stills, posters, textures and clips
```

## Run locally

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

## Media pipeline

The original footage lives outside the repository (it is far too large for git).
Web assets in `public/media/` were generated with ffmpeg:

```bash
# 720p web clip, fast-start, no audio
ffmpeg -ss 42 -to 104 -i source.mp4 \
  -vf "scale=1280:-2:flags=lanczos,fps=30" \
  -c:v libx264 -profile:v high -crf 27 -preset veryfast -pix_fmt yuv420p \
  -movflags +faststart -an public/media/tour-academic.mp4

# poster frame
ffmpeg -ss 88 -i source.mp4 -frames:v 1 -vf "scale=1280:-2" -q:v 3 public/media/poster-academic.jpg

# gallery still
ffmpeg -ss 119 -i source.mp4 -frames:v 1 -vf "scale=1600:-2" -q:v 3 public/media/brick-classroom.jpg

# surface texture (crop then downscale)
ffmpeg -ss 119 -i source.mp4 -frames:v 1 \
  -vf "crop=1200:900:900:900,scale=512:384" -q:v 4 public/media/tex-brick.jpg
```

### Source footage notes

| File | Status |
| --- | --- |
| `1000304284_squeezed.mp4` | 1280×720, 12m19s — used for gate and sports area |
| `1000304289_squeezed.mp4` | 1280×720, 1m29s — used for the plaza |
| `20261215_115858.mp4` | 3840×2160, 2m54s — main source, best quality |
| `20261215_115438.mp4` | **Corrupt** — `moov` atom missing, recording not finalized |
| `20261215_120209.heic` | Still, converted to `campus-photo.jpg` |

The corrupt clip can potentially be repaired with `untrunc`, using the healthy 4K
clip from the same device as a reference file.

## Reliability and operations

The site is designed to stay available and to fail visibly rather than silently.

| Concern | How it is handled |
| --- | --- |
| Reproducible builds | Deploys run `npm ci` against the committed `package-lock.json` on a pinned Node 22, so a dependency publishing a new version cannot change a build overnight |
| Broken assets never ship | `scripts/verify-build.mjs` runs after every build and fails the workflow if a referenced media file, JS/CSS bundle or required root file is missing, empty or oversized |
| Build failures are visible | `npm run check` runs the build and the verification locally; the same gate runs in CI before publishing |
| Runtime failure | WebGL support is detected first; scene construction is wrapped in `try/catch`; `webglcontextlost` is handled. Any failure shows a readable message linking to the photographs instead of a blank canvas |
| Slow or failed media | Images get a neutral pattern on error, video shows an explanatory message, and media is lazy-loaded |
| Availability monitoring | `.github/workflows/health.yml` probes the published page and a sample of assets every six hours and records a failure in the Actions tab |
| Third-party dependencies | Fonts are self-hosted (Fraunces, Inter — 113 KB total); the site makes no request to Google Fonts at runtime |
| Search and sharing | `robots.txt`, `sitemap.xml`, canonical URL, Open Graph tags, favicon and web manifest are all shipped |
| Media weight | Video clips are re-encoded for the web: total media dropped from 92.7 MB to 42.9 MB |

To reproduce the full gate locally:

```bash
npm run check
```

## Roadmap

- Survey exact building positions with a GPS walk-through and replace approximate geometry
- Add accessible route guidance and destination search
- Add more photographs once the compound is re-surveyed
- Improve performance on low-end Android devices
- Swahili language toggle

## Technology

- [Vite](https://vite.dev/) 7
- [Three.js](https://threejs.org/) 0.180
- HTML, CSS and vanilla JavaScript
- GitHub Pages deployment workflow

## Project identity

Created as an independent student project. Not affiliated with, endorsed by, or
published by Ruaha Catholic University unless written authorization is obtained.
Building positions are modelled from camera footage and are approximate.
