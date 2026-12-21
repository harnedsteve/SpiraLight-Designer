# LED arm profile development (Designer 0.7.3)

The Designer stores named physical LED arm definitions independently of the
primary and secondary positions. Choose an active profile for the primary
editor and a second profile in the Composition section. Assignments and
profiles are retained in browser local storage on the same site origin.

In Manage profiles, create a profile (select New profile), edit it, save an
edited copy with Save as new, or delete it. Deleting an assigned profile
clears that saved assignment but preserves the current editor's geometry.
Profile changes update any explicitly selected instances of that profile;
they never remap LED indices, source reference geometry, colors, brightness
settings or effects. Loaded compositions use their original target geometry
snapshots until the user explicitly selects a saved profile.

The profile file format matches the firmware's existing schema v1
`led-arm-profile` records: ID, name, LED count, first offset, spacing, and
Master Brightness Limit. Density is entered in LEDs per metre and converted
to spacing without rounding. The Designer's active LED limit follows the
current ESP32 controller capacity (10, or the strip count if smaller). The
master brightness limit is preserved for interchange, not applied to pattern
brightness or the preview.

Import accepts a single profile object or an array, including the firmware's
GET /led-arm-profiles response. Identical records are skipped. Name conflicts
are imported under a unique name without overwriting existing records; IDs
that collide are regenerated. Export selected produces a profile object;
Export all produces an array. Current firmware has no file-import UI yet.
Profile import/export buttons in the Phone UI can be added later against the
same JSON schema; this increment does not require a controller update.

The dedicated arm-profiles-test page uses its own service worker/cache and
manifest. Existing stable, hardware-test, preview, and effects-hardware-test
pages are not changed by the test publication. The development branch updates
the stable entry point only when reviewed and merged.

## Tests

Run the dependency-free host regression:

```sh
node tests/led-arm-profiles-host.cjs
```

For a full browser regression using Playwright and Chromium, serve the
repository with `python3 -m http.server 8765`, then run:

```sh
node tests/led-arm-profiles.cjs http://127.0.0.1:8765/index.html
```

Set CHROMIUM_PATH for the locally installed Chromium executable. The host
regression uses the actual inline JS and stubs the DOM, canvas and local
storage. It covers CRUD, persistence, independent assignment, density
conversion, firmware JSON, conflicts, invalid imports, original pattern
reference geometry and effects, composition edit/apply/cancel, and storage
errors. It does not establish actual browser rendering.
