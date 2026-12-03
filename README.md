# Whitebox

A browser sandbox for building your own art gallery and hanging real paintings from Wikimedia Commons.

You build in a 120 × 120 × 120 m volume on a 1 m grid. You choose an outdoor setting and set the time of day. Then you walk through the result as a visitor.

**Play:** https://edmorais.github.io/Whitebox/

## Features

- **Grid building.** Most parts are 2 × 2 m: floors, ceilings, walls, doorways, windows and glass walls. Floors, ceilings, walls, doorways and windows also come in 3 × 3 m and 4 × 4 m, and stairs and ramps rise 2, 3 or 4 m. There are also railings, plinths, benches and columns. Half-height and 1 m parts allow finer detail. Walls snap to grid lines as thin panels, and corners join cleanly.
- **Fast placing.** Drag to place a row of walls or fill an area with floor. Shift-drag draws walls around a whole room. You can stack walls 1–3 high and work on any level.
- **Materials.** Choose plaster, concrete, oak, walnut, marble, brick, terrazzo or metal for each piece, and tint it any colour.
- **Real paintings.** Search Wikidata's catalogue of paintings, browse movements and museum collections, or paste any Commons or Wikidata link. Paintings hang at their real size when Wikidata records it. Six frame styles are available.
- **Lighting.** Downlights, ceiling panels, pendants, wall sconces, picture lights and 2 m LED strips. Strips snap to the nearest edge of any surface and wash the wall next to them. Each light has a colour temperature and a brightness.
- **Six environments:** meadow, coast, desert, alpine (snowfields, pines, jagged peaks and a frozen tarn), small city and big city. A moving sun and sky, stars at night and lit city windows follow the time-of-day slider.
- **Artistic looks.** Render the building and landscape as *Realistic*, *Cinematic* (sun shafts, film grain, depth of field when walking and a colour grade that follows the time of day), *Painterly* (an oil sketch with brushwork), *Model* (clay surfaces with fine ink edges, like an architect's maquette) *Ink and wash* (pen lines and watercolour on paper) or *Woodblock* (an ukiyo-e print with flat pigments, key lines and a graded sky). The paintings themselves are never stylised. The look is saved with the gallery, and visitors can choose their own.
- **Living cities.** The big city mixes glass, office, limestone, art deco and brick towers: round towers, twin towers, setbacks and podiums with spires, beacons and lit crowns. The small city has brick and stucco walk-ups with shopfronts, cornices and water tanks. Both have parks, street trees, crossings, street lamps, parked cars and moving traffic.
- **Preset galleries.** Nine ready-made buildings to visit or remix, each using height rather than a single floor: *Northern Renaissance* (a stone nave with a clerestory in the Alpine valley), *Renaissance to Baroque* (a palazzo around an open cortile), *Romanticism to Realism* (a tall hall with a ramp to a mezzanine), *Impressionism and After* (stepped terraces behind a glass front on the sea), *Art Nouveau and Symbolism* (a glass-and-iron winter garden with a bridge between balconies), *Toward Abstraction* (a white cube with a spiral of ramps around an open void), *Japanese Prints* (three stacked timber pavilions), *Ink and Gold* (a desert courtyard house with handscrolls up to 6 m long and a tower room for miniatures) and *Women Artists* (an atrium tower with a roof terrace). Opening one makes your own copy.
- **Picker and paint.** The Picker in the Edit tab turns your tool into whatever you click, in its style. *Copy style* in the inspector loads the Paint tool with a piece's material and colour.
- **Photo mode.** Press C or the camera button: the interface steps aside for a framing overlay (screen, 16:9, 4:5, 1:1 or a postcard with the gallery's name). Choose a focal length, click to focus with real depth of field, change the look and the time of day, then take the picture at up to twice screen resolution. Save it as a PNG, or share it from a phone.
- **Sound.** Everything you hear is synthesised in the browser, with no audio files. Pieces knock into place by material (wood, stone, glass, metal), footsteps change with the floor and the ground outside (grass, sand, snow, pavement), and each setting has its own ambience by day and night: wind, waves, birds, crickets, traffic. Rooms add reverb and muffle the outdoors. Volume and mute are in the setting and time menu.
- **Walk mode.** Walk around the gallery at eye height, with a gentle stride, collision and stairs. The gallery's name fades in the first time you walk it. A museum label eases in when you stop in front of a painting, with the curator's note if there is one.
- **Guided tour.** Press T or *Guided tour* and the camera glides from work to work, framing each one, with its label and note. It moves on by itself every few seconds, or step with Q and E. Walking away ends it, and *Resume tour* picks it up again at the stop you left. Curators can number the stops and leave works out in the inspector; the rest follow the hanging, room by room and floor by floor.
- **Visitors' murmur.** An optional soft murmur of other visitors indoors, in the setting and time menu.
- **Saving.** Galleries save automatically in your browser, and you can keep several. Export any gallery as JSON to back it up or share it, and import it again later.
- **Input.** Mouse and keyboard, or a gamepad. Phones and tablets open in a view-only walking mode.
- **Installable app.** Whitebox is a progressive web app: install it from the browser (or with the Install button in the top bar) and it runs in its own window and works offline. The app is cached on first visit, and artwork images are cached as you view them, so galleries you have visited still show their paintings offline.

## Controls

| Action | Keyboard and mouse | Gamepad |
|---|---|---|
| Move / fly | W A S D (build mode flies where the camera points), X up, Z down, Shift faster | Left stick, RT / LT |
| Look | Right-drag (build); click or left-drag (walk) | Right stick |
| Place, select | Click; drag for rows and areas | Ⓐ at the centre dot |
| Rotate | R | Ⓧ |
| Delete | Del | Ⓑ |
| Picker (copy item into tool) | F or middle-click | |
| Build level | PgUp / PgDn or Shift + wheel | D-pad ↑ ↓ |
| Grid 1 m / 2 m | G | |
| Quick tools | 1–0 | LB / RB |
| Art browser | P | |
| Guided tour: start / end, previous / next, pause | T, Q / E, Space | |
| Photo mode, take picture | C, Enter | |
| Build / walk | Tab or V | Ⓨ |
| Undo / redo | Ctrl+Z / Ctrl+Y | View button |

Press **H** in the game for the full list and the graphics quality setting.

## Gallery file format

An exported gallery is a JSON file with `"format": "whitebox-gallery"` and `"version": 1`:

```json
{
  "format": "whitebox-gallery",
  "version": 1,
  "name": "First gallery",
  "environment": "meadow",
  "time": 15.5,
  "pieces":    [{ "id": "…", "kind": "wall", "x": -8, "y": 0, "z": -6, "rot": 0, "mat": "plaster", "color": "#f4f1ea" }],
  "paintings": [{ "id": "…", "qid": "Q45585", "file": "…", "title": "The Starry Night", "pos": [-7.9, 1.5, 2.8], "face": "px", "w": 0.921, "h": 0.737, "frame": "gilded", "note": "…", "tour": 1 }],
  "fixtures":  [{ "id": "…", "kind": "strip", "pos": [-7, 4, -5.85], "face": "ny", "axis": 0, "kelvin": 3500, "intensity": 1 }],
  "spawn": { "pos": [0, 1.62, 13], "yaw": 0, "pitch": -0.05 }
}
```

The coordinates are in metres. The build volume runs from −60 to 60 on X and Z, and from 0 to 120 on Y. The importer checks every value, clamps positions to the volume, and skips anything it does not recognise. A painting's optional `note` (up to 600 characters) shows on its label and in the tour; `tour` sets its stop number, and 0 leaves it out.

## Development

You need Node.js 20 or later.

```sh
npm install
npm run dev        # http://localhost:5183
npm run build      # type-check and build to dist/
```

The code uses React Three Fiber (three.js), TypeScript, Vite and Zustand.

| Folder | Contents |
|---|---|
| `src/core` | The data model, piece catalogue, placement and snapping rules, the JSON format and browser storage. |
| `src/world` | The 3D scene: structure (instanced), paintings, light fixtures, environments and build tools. |
| `src/controls` | One input layer for keyboard, mouse, gamepad and touch, and the fly and walk camera. |
| `src/wiki` | The Wikidata and Commons client. It sends one request at a time and backs off when rate-limited. |
| `src/ui` | The interface overlay. |
| `src/presets` | The preset galleries, the kit that builds them, and `art.json`, made by `node scripts/fetch-art.mjs` from Wikidata and Commons. |

The game generates all its textures and landscapes in code. The only images it loads are the artworks.

The service worker and web manifest come from `vite-plugin-pwa` (configured in `vite.config.ts`); the app icons in `public/` are generated from `public/logo.svg` with `npx pwa-assets-generator`.

## Deployment

The workflow in `.github/workflows/deploy.yml` builds the site and publishes it to GitHub Pages on every push to `main`. To turn it on, go to **Settings → Pages** in the repository and set **Source** to **GitHub Actions**.

### Windows desktop app

Whitebox also builds as a Windows desktop app with [Tauri 2](https://tauri.app) (the `src-tauri` folder). It is the same page in a native window: it needs no service worker, and web links open in your browser.

- **On GitHub:** the workflow in `.github/workflows/desktop.yml` builds an NSIS setup and a portable `.exe` that runs without installing. Run *Windows desktop build* from the **Actions** tab and download the `whitebox-windows` artifact, or push a version tag (`git tag v0.2.0`, then `git push --tags`) to attach both to a draft release.
- **Locally:** install [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/), then run `npm run tauri dev` for a window on the dev server, or `npm run desktop` to build the setup into `src-tauri/target/release/bundle/nsis/` (the portable app is `src-tauri/target/release/whitebox.exe`).

The portable version needs the Microsoft Edge WebView2 runtime, which Windows 11 and up-to-date Windows 10 already have (the setup installs it if it is missing). Both keep your galleries in `%LOCALAPPDATA%\io.github.edmorais.whitebox`, not next to the program. Neither is code-signed, so Windows SmartScreen warns on first run (*More info → Run anyway*).

## Credits

- Artwork images come from [Wikimedia Commons](https://commons.wikimedia.org) and are used under their own free licences. Most are public domain. The in-game **Art credits** panel lists each work with its licence and a link to its source.
- Artwork metadata comes from [Wikidata](https://www.wikidata.org) (CC0).
- Whitebox is an independent project. It is not affiliated with the Wikimedia Foundation.

## License

The code is released under the [MIT License](LICENSE). This licence does not cover the artworks: each image keeps the licence shown on its Commons page.
