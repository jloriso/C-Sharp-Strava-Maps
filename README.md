## GpxWorldMap

GpxWorldMap reads `.gpx.gz`, `.tcx.gz`, and `.fit.gz` activity files, optionally
matches them with a Strava activities CSV, writes generated HTML pages to disk, and
serves an interactive local site. The root page is a shared index shell: it loads
the app navigation once and displays one content page at a time.

### Pages and controls

- **Weekly Mileage** shows separate, vertically stacked Run, Bike, and Other charts.
  Each chart has its own date slider and Start, Older, Newer, and Latest buttons.
  The chart window shows up to 26 weeks; Older/Newer move it by 12 weeks.
- **Maps** shows one map at a time, opening on the Line Map. Its Line Map / Heatmap
  toggle is the only way to reach the two maps (they are not in the top navigation);
  switching retains the timeline date, activity type selection, map center, and zoom.
  The current map stays visible until the other has loaded and rendered; a loading
  indicator disables map controls during the switch. Both maps stay loaded afterwards,
  so switching back is immediate. On first load a spinning globe is shown until the
  map has rendered, then the map and toggle appear together.
- **Map Editor** opens the same Line Map and Heatmap, with the map-type toggle,
  basemap layers, and zoom controls. Activities use their category colors, and the
  timeline control is omitted. The editor's control selector offers
  **Bookmark** and **Activity Types**. Bookmark lets you add a bookmark at the current
  map center and zoom, remove bookmarks, or drag them to change their order. Changes are saved
  immediately; duplicate names and locations are rejected. Activity Types shows category
  toggles at bottom left, color palettes at top right, and collapsible raw CSV activity-type
  lists at bottom right. Click a raw type to open its activity list; the first 20 map-backed
  activities load on demand, with previews fetched as they enter view and a Load more button
  for subsequent pages. Types without any mapped activities are not offered. From the top
  of the popup, add the type to an existing category or create a category. Categories and their unique
  colors are saved in `activity-categories.json` beside the Web config; changes synchronize
  between Heatmap and Line Map and affect map colors/visibility, not charts or the activity
  feed. The color palette is limited to 24 choices (four rows), with each swatch's name and
  hex value shown on hover. Zoom and layer controls are hidden while editing activity types.
  When Maps or Map Editor opens, the initial view is the first saved bookmark.
- **Heatmap Editor** opens the complete activity heatmap with live appearance controls.
  Radius, blur, intensity, contrast, minimum opacity, and zoom influence adjust the
  display; logarithmic, square-root, and linear normalization change how raw activity
  counts become heat; and palette presets change the colors. Each control has an
  information icon with a hover description. Reset restores the normal heatmap defaults,
<<<<<<< HEAD
  and Save preset stores the current settings in the browser.
=======
  and Save preset stores the current settings in the browser. Maps and Map Editor load
  the saved preset whenever they show the heatmap.
>>>>>>> heatmap-customizations
- **Heatmap** displays activity points by category. It opens at Latest with every
  activity shown; the timeline steps back through dated activities chronologically,
  and undated activities remain as a baseline. Start/Older sit to the
  left of the slider and Newer/Latest to the right.
- **Line Map** shows route activity in the current viewport, also opening at Latest
  with all routes drawn. Its chronological timeline uses the same controls. Panning
  or zooming recalculates which revealed routes intersect the viewport. Clicking a
  route opens a popup with its type and date; its **View activity details** link
  opens a larger dialog with that activity's full Activities-page card (description,
  stats, shoes, and a route map with playback). Esc, the × button, or clicking
  outside the dialog closes it.
- **Activities** is a feed of every activity with a route, newest first, grouped
  under month headings. Each card shows the activity description, the route on its
  own line map (a green start dot and a checkered finish dot), the distance, the time
  (the CSV's Moving Time, falling back to Elapsed Time), the pace (runs, walks, and
  hikes) or speed (everything else), and the shoes or other gear used. Shoes come
  from the Activity Gear column, matched to `shoes.csv` in the same folder as the
  activities CSV to show the shoe's name, brand, and model. The play button in each
  map's bottom-left corner draws the route out from start to finish (pause and replay
  as needed).
  Scrolling down keeps loading older activities until the very first one. The
  activities are fetched 20 at a time from `activity-feed/page-N.json`, and each card's map
  only exists while it is near the screen. Each activity is also served on its own at
  `activity-feed/activities/{id}.json` for the Line Map's details dialog.

On the regular Maps page, both maps include category visibility checkboxes, a Home
button, and a Jump to control for these preset views (a view is highlighted only
while the map is still showing it):

| Location | Latitude | Longitude | Zoom |
|---|---:|---:|---:|
| Chicago (default bookmark) | 41.9 | -87.64 | 11 |
| Kalamazoo | 42.2 | -85.6 | 12 |
| USA | 38.0 | -94.8 | 5 |
| World | 20.0 | 0.0 | 3 |

### Requirements

- [.NET 8 SDK](https://dotnet.microsoft.com/download) or later.
- [Node.js](https://nodejs.org) 20.19+ or 22.12+ (with npm). Building `Web/Web.App`
  installs the platform-specific npm dependencies as needed and incrementally
  rebuilds the TypeScript pages.
- Internet access in the browser to load Leaflet, Chart.js, and map tiles from
  public CDNs.

### Run the API and Web processes

Copy `gpxworldmap.config.example.json` to `gpxworldmap.config.json` and set the input
paths. Start the API and Web processes in separate terminals, in that order:

```sh
./Api/run-api.sh
```

Then, in another terminal:

```sh
./Web/run-web.sh
```

On Windows, use `Api/run-api.bat` and `Web/run-web.bat` in separate terminals. The
API reads the activity folder, CSV, and cache settings and computes the page data.
The Web process fetches that data over HTTP, serves the site, and opens it in your browser.
The Web process exits with an explicit connection error if the API is not running.

The API listens at `http://localhost:5080` by default. Set
`GPXWORLDMAP_API_LISTEN_URL` to change its listen address, and set
`GPXWORLDMAP_API_URL` in the Web process if it should connect to a different API
address. The API health check is at `/health`; its OpenAPI document is at
`/swagger/v1/swagger.json` and the interactive UI is at `/swagger`.

Both launchers accept `--config path/to/other.json` to use a different config file.
The API also accepts the existing positional activity-folder, CSV, and output-path
arguments, plus `--no-cache`.

The Web launcher shows a reload menu after the server prints its startup URL.
CSS, TypeScript, and HTML are bundled together, so there is one frontend reload
option; refresh the browser page to see changes. Frontend pages are reloaded from
the rebuilt templates without restarting the Web process. Rebuilding C# or
reloading all restarts the Web process.

The API computes and caches activity data when it starts. To load changed activity
files or configuration, restart the API process first, then restart the Web process
so it fetches the new data.

The app writes the three generated content pages to their configured paths and
serves those pages plus the Maps page locally. The heatmap and line-map pages are
small shells that fetch their activity data from a sibling `<page>.data.json` file
(written next to the HTML), so the map appears immediately and fills in when the
data arrives.

Activity files are parsed in parallel, and the parsed results are cached in
`<heatmap output folder>/.cache/parsed-activities.bin`. Later runs re-parse only
files that are new or whose size or modification time has changed. Delete the
cache file, or pass `--no-cache`, to force a full re-parse. Open the root URL printed by the
program (for example, `http://localhost:<port>/`). Serving over HTTP is needed for
map tiles; browser requests from `file://` pages do not include the expected
Referer header.

### Configuration

The configuration fields are:

| Field | Purpose |
|---|---|
| `GpxFolder` | Folder containing activity files; searches this folder only, not subfolders. |
| `CsvFile` | Optional activities CSV used to match metadata and dates. |
| `OutputHeatmapHtml` | Heatmap output path. |
| `OutputLineMapHtml` | Line-map output path. |
| `OutputWeeklyMileageHtml` | Weekly mileage output path. |
| `CartoApiKey` | Optional CARTO tile API key. |
| `CacheFile` | Optional parsed-activity cache path; defaults to `.cache/parsed-activities.bin` beside the heatmap output. |

Output paths default to `heatmaps/standard_heatmap.html`, `heatmaps/linemap.html`,
and `heatmaps/weekly_mileage.html`. The local server routes each generated page by
its filename, while the root index shell remains the application entry point.

### Activity data and maps

The optional CSV recognizes these headers (case-insensitive): `Activity ID`,
`Activity Date`, `Activity Name`, `Activity Type`, `Activity Description`, and
`Filename`. Matching uses the numeric ID in `Filename` first and falls back to
`Activity ID`. Missing or unparseable dates are omitted from the mileage chart and
chronological map timeline; if no dates are available, maps remain in their static
all-activity view.

The heatmap rounds coordinates to six decimal places and weights repeated points
for contrast. The line map snaps routes to a 25-meter grid, counts distinct
activities on each edge, and combines adjacent edges into lines with one of six
frequency tiers. Route layers are created and drawn only when an activity is
revealed in the timeline and its route bounds intersect the current map bounds.

### Project layout

```text
Api/Api.sln                                 # API host and data-processing projects
Web/Web.sln                                 # Web application and presentation projects
Directory.Build.props                       # shared target framework / nullable settings
Api/Api.Host/                               # HTTP API process; owns config, ingestion, and page data
Api/Api.Config/                             # config models and CLI/config loading
Api/Api.FileReader/                         # parallel cached file loading; CSV/GPX/TCX/FIT/gzip readers
Api/Api.Models/                             # activity metadata, tracks, parsed geometry
Api/Api.Processing/                         # CSV join, track assembly, and all page data builders
Api/Api.Shared/                             # activity IDs, categories, distance
Web/Web.App/Program.cs                      # fetches API data and serves the site
Web/Web.App/Features/Controls/Bookmark/     # bookmark persistence and HTTP request handler
Web/Web.App/Features/Maps/ActivityCategory/ # saved map category configuration and request handler
Web/Web.Pages/                              # page builders and frontend page source
Web/Web.Pages/Index/                        # root shell page and navigation
Web/Web.Pages/Activities/                   # activity feed and shared activity card
Web/Web.Pages/Charts/                       # mileage chart
Web/Web.Pages/Maps/                         # map pages, shared map behavior, and switcher
Web/Web.Pages/Features/Shared/              # shared TS types, page-data reader, iframe messages
Web/Web.Pages/package.json, tsconfig.json   # frontend (TypeScript + Vite) build
Web/Web.Pages/vite.config.ts                # Vite config (single-file HTML output)
Web/Web.Pages/scripts/build-pages.mjs       # builds page templates into dist/
Web/Web.Controls/                           # shared page controls (TypeScript + CSS)
Web/Web.Controls/Shared/                    # shared control styles
Web/Web.Rendering/                          # HTML template loader and page data builder
Web/Web.Server/                             # local HTTP server and browser launch
```

`Web.Pages` owns the Charts, Maps, and Activities page builders and frontend assets,
and the root index shell. `Web.Controls` owns the TypeScript/CSS controls those pages
use. Each page is an `.html` + `.ts` (+ `.css`) next to its C# `*HtmlBuilder`.
Activity computation happens in the API process: `ActivityIngestion` loads the files, then
`SiteDataBuilder` runs the `*DataBuilder`s concurrently and returns finished JSON.
The Web process fetches that result from `/api/v1/site-data`, builds the HTML shells,
and serves the pages and browser-facing JSON on its own origin. The web-side C#
builder serializes settings and data into the page's
`<script id="page-data" type="application/json">{{PAGE_DATA_JSON}}</script>` block
(via `PageDataBuilder`); all markup and behavior live in TypeScript. Controls are
typed modules that pages import, e.g. `addBookmarkControl(map, locations, ...)`.

The API retains raw CSV activity types in its map payloads and exposes all discovered
values, including CSV-only activities without route geometry. The Web app uses a JSON
sidecar next to its config to map each raw value to a map category. New values are added
to their default Run, Bike, or Other category on startup; category moves and colors persist
across restarts.

### Frontend development

Building `Web/Web.App` (or `Web/Web.sln`) compiles the frontend automatically. To
work on the TypeScript directly, run these from `Web/Web.Pages/`:

```sh
npm install          # first time only
npm run typecheck    # tsc --noEmit
npm run build        # type check + build every page into dist/
```

To add a page, create its `.html`/`.ts` and add it to the `pages` list in
`scripts/build-pages.mjs`. Pass `-p:SkipClientBuild=true` to `dotnet build` to skip
the npm step.

### Tuning

- Edit the preset "Jump to" views in
  `Web/Web.App/Features/Controls/Bookmark/bookmarks.json` (the first one is where maps
  load into). `BookmarkStore` loads and saves this file.
- Change heatmap rounding and weight clipping in
  `Api/Api.Processing/Heatmap/HeatmapDataBuilder.cs`.
- Change line-map grid size and frequency tiers in
  `Api/Api.Processing/Linemap/LineMapDataBuilder.cs`.
- Change the mileage chart window and navigation step in
  `Web/Web.Pages/Charts/WeeklyMileage/weeklymileage.ts`.
- Change the activity feed page size and route simplification tolerance in
  `Api/Api.Processing/ActivityFeed/ActivityFeedDataBuilder.cs`.
