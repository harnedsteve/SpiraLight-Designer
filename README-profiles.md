# LED arm profile development (Designer 0.7.4)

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

The profile file format extends the firmware's existing schema v1
`led-arm-profile` records: ID, name, LED count, first offset, spacing, and
Master Brightness Limit, with optional Designer-only `mainRadiusMm` metadata.
Both Designer positions have matching radius step controls and Save to Profile.
Selecting a saved profile or starting a browser session uses its saved design
radius; profiles without that field leave the current working radius unchanged
when selected (the historical 380/500 mm defaults are used at initial startup).
Saving a radius changes only the named profile default; the other position's
working radius remains independent. Opening a saved pattern or Composition
retains its recorded design radii; starting a new pattern retains the current
working radius. Editing a profile default in Manage profiles does not change
a working design until the profile is selected again. The firmware still uses
its physically installed, independently saved radii; no firmware updates are
required. Firmware profile exports lacking a radius preserve a matching
Designer profile's saved radius. A newer profile import can fill in a missing
radius without overwriting an existing radius. Density is entered in LEDs per metre and converted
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

## v0.7.5 — ESP32-S3 effect editor parity

Integrates the existing experimental path-effect editor, exposure color timelines,
visible-path brush, preview filters and pinned preview into the profile-enabled
Designer. Uses the current Phone UI's interval renderer and event validation for
the ESP32-S3 LED firmware (256 events / 48 KiB compact JSON per pattern). Opening
an unsupported or invalid event collection reports an error without replacing
the current draft. Export validates the complete collection; exported effects
are not normalized, reordered or rewritten merely by opening a pattern or
changing a target profile. Explicit LED-index changes move associated effects;
removing an LED removes its effects. Clear effects removes path effects only,
not exposure timelines.

Composition previews render both event arrays independently using each arm's
target geometry and pattern-local illumination progress. Arm 2 Apply/Cancel
retains the primary pattern and its effects. This increment does not alter
composition motion or start-angle conventions, firmware, or profile storage.
The pinned preview copies the rendered image once rather than brightening it
with multiple overlaid copies.

Host regression tests additionally exercise effects import and validation,
representative effect evaluation, editing, path tapping, brush undo, timeline
creation, pin/unpin and composition apply/cancel with independent effects.
Full physical render and browser interaction should be checked on the test page.

## v0.7.7 — Dual-arm design workflow

Create, import, clear or edit the secondary pattern from the arm editor
controls near the top of the page. While editing the secondary pattern,
Apply commits that draft and returns to primary; Cancel restores the primary
draft, common exposure and illumination starts. Each arm keeps its own geometry,
LED configuration and effects. Preview visibility selections are retained when
switching editors. The same editor controls and common exposure are used for
either arm. Loading a standalone pattern into an existing composition does
not replace its common exposure.

Choose Active arm or Combined composition above the preview. The combined
preview uses one common scale and includes both arms' full paths and independent
effects. Both the secondary pivot and the LED arm's outward start orientation
are opposite the primary. A pinned combined preview stays combined when the
active-arm preview is selected for painting or tapping effects.

Optional illumination starts default to zero seconds. The timing follows the
firmware's maximum of the two closure revolution counts (not LCM); each
illumination duration is common exposure times local R divided by shared R.
A shorter pattern can start later only if it can complete within the exposure.
The longest pattern must start at zero. A delay rotates both the pivot and LED
path by the Main Arm's angular travel before that arm begins illuminating;
the original position effects are evaluated using that arm's pattern-local
progress. Changing a delay does not change the path shape or effect definitions.
If an edited exposure or closure value no longer accommodates a selected delay,
the entered value is retained and composition export requires it to be corrected.

Composition v2 files now include optional per-arm `illuminationStartSeconds`;
older composition files without the field open with zero starts. The outer
common exposure is also written to both embedded patterns. Individual pattern
exports do not carry a composition delay. The Phone UI already has per-arm
illumination-start fields but does not yet import the complete composition
automatically: load the individual patterns and enter nonzero starts manually.
No controller firmware or Phone UI changed in this Designer release.

Host tests exercise both arms, the shared timing and rotation, opposite pivot
and LED orientation, optional starts, file round-trip and legacy import,
secondary creation and transactional Apply/Cancel, pinning the combined view,
and validation of illumination windows.

## v0.7.8 — Independent pattern durations

The active editor's **Pattern Duration (seconds)** belongs to that pattern
alone. Its motor-speed readouts and timeline stop times describe standalone
execution. Creating a secondary pattern initially copies the primary's
duration, but subsequent edits and pattern imports keep both independent.

Composition settings has a separate **Pattern Duration (seconds)** for the
combined run, initialized from the primary when a second pattern is added.
The combined preview shows the composition duration, shared Main Arm RPM,
and the calculated illuminated duration and start/end for each pattern.
The actual timing rule is unchanged: one shared Main Arm speed, the
maximum of both closure revolution counts, and each pattern illuminating
for its own closure revolutions. Optional illumination starts still default
to zero. No camera shutter control or camera timing is represented.

Composition exports keep the original individual pattern durations in the
embedded patterns and store the composition duration at the outer level,
using the existing v2 exposureSeconds fields. Imports use the outer
duration only as a fallback for older embedded patterns missing a duration.
A file saved by v0.7.7 with both durations overwritten by the common
duration cannot recover the original durations without the original
pattern files. Cancel restores composition timing and the previous
patterns; Apply retains each arm's own duration. This supersedes the
common-exposure editing and export behavior described in v0.7.7 above.
No Phone UI or firmware changes. Host tests verify independent duration
editing, imports, exports, speed calculations, apply/cancel and delayed
illumination.

## v0.7.9 — Pattern rotation in degrees

Set either pattern's whole-pattern rotation (0–360 degrees, 360 equivalent
to zero). Both default to zero; these are separate from the LED arm starting
angle. The preview rotates all paths and effects rigidly, using the same
angular phase as the production motion plan. The composition's selected
Pattern Duration and maximum pattern closure count still determine Main Arm
speed. A rotation can extend the illuminated run, without increasing RPM or
changing either pattern's illumination duration. The readout shows the
time of the last LED-off event relative to the nominal start and the amount
beyond Pattern Duration, if any. Main Arm travel is rounded up to whole
revolutions for the existing return-to-home motion; any remaining travel is
dark. The camera is not controlled or represented.

Composition v2 stores per-arm patternRotationDegrees, derived
illuminationStartSeconds, the requested exposureSeconds, derived
illuminationEndSeconds and mainArmRevolutions (whole-turn travel). Pattern
files are unchanged. Old seconds-based compositions convert to equivalent
angles modulo 360; whole dark turns in old delays may disappear. A new
composition requiring extra travel is not executable by old firmware
or editable by earlier Designers that reject the extended revolution count.
The Phone UI v0.1.68 supports matching angle-based controls.

## v0.7.10 — Dark mode

The header includes a Dark mode checkbox. On first visit the interface follows
the device's color-scheme preference; manually selecting light or dark saves
that choice in browser-local storage. The theme is applied early in the
page head before rendering. The preference belongs to the browser and origin,
not to a pattern, profile or controller setting. If browser storage is
unavailable, the toggle still works until the page is reloaded.

Dark mode changes the page, cards, text, form controls, buttons and browser
theme-color metadata. It does not filter the preview canvases, change an LED
color or brightness, or change layout, timing or effects. The test page and
Designer on the same origin share the preference. Theme initialization and
persistence are covered by tests/dark-mode.cjs. Controller UI preferences
are independent because the Phone UI is served from the controller's origin.

## v0.7.11 — Publication consolidation

The v0.7.10 profile-enabled Designer is now the single published build at the repository root. Its firmware-compatible pattern, effect, composition and profile behavior is unchanged. The old preview, hardware-test, effects-hardware-test and arm-profiles-test pages contain redirects only. The old profile-test worker retires its own cache/registration on activation. Open the root page online once before using it offline; install it in place of an older installed profile-test web app. The root cache version is incremented so old stable cached Designer assets are refreshed. No browser profile/theme storage is cleared by this release.

Run `node tests/publication.cjs` to check the canonical build, retired URLs and cache retirement.
