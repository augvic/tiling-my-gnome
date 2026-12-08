<div align="center">

<img src="icon.png" width="160" alt="Tiling My GNOME icon — GNOME's foot inside a tiled window grid with a neon gradient border" />

# Tiling My GNOME

**A Hyprland-inspired tiling window manager for GNOME Shell.**
Windows arrange themselves automatically, with configurable layouts, gaps, animated gradient borders and smooth animations — without leaving GNOME.

[![GNOME Shell 51](https://img.shields.io/badge/GNOME%20Shell-51-4A86CF?logo=gnome&logoColor=white)](https://www.gnome.org/)
[![Wayland](https://img.shields.io/badge/Wayland-native-FFBC00?logo=wayland&logoColor=black)](https://wayland.freedesktop.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![GJS](https://img.shields.io/badge/GJS-ES%20modules-F7DF1E?logo=javascript&logoColor=black)](https://gjs.guide/)
[![GTK4 + libadwaita](https://img.shields.io/badge/Preferences-GTK4%20%2B%20libadwaita-4A86CF?logo=gtk&logoColor=white)](https://gnome.pages.gitlab.gnome.org/libadwaita/)
[![Architecture: FCA](https://img.shields.io/badge/Architecture-Fractal%20Component-8A2BE2)](https://github.com/augvic/fractal-component-architecture)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

</div>

---

## Table of contents

- [Why](#why)
- [Features](#features)
- [Layouts](#layouts)
- [Default keybindings](#default-keybindings)
- [Installation](#installation)
- [Configuration](#configuration)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Translations](#translations)
- [Development](#development)
- [Known limitations](#known-limitations)
- [Credits](#credits)
- [License](#license)

## Why

GNOME is polished and stable, but it is a floating window manager: every new window lands wherever the app asks, and arranging them is up to you. Tiling compositors such as [Hyprland](https://hyprland.org/) do the opposite — every window gets a slot in a layout automatically — and they look great doing it, with gaps, gradient borders and fluid animations.

**Tiling My GNOME brings that workflow into GNOME Shell itself.** You keep GNOME's apps, settings, overview, notifications and extensions, and gain:

- automatic tiling with Hyprland's layouts (**Dwindle**, **Master**, and more);
- gaps between windows and around the screen;
- borders with **multi-color, animated gradients** using Hyprland's own color syntax;
- borders that **follow each window's real corner shape** (square, slightly rounded or Adwaita-rounded), detected automatically — or **one rounding forced on every window**, square or rounded, with the border following it;
- smooth animations when windows open, close, swap or resize;
- resizing tiles with the mouse (drag the gap between two windows) or the keyboard.

## Features

### Tiling
- **Five layouts**: **Dwindle** (Hyprland's default), **Master**, **Grid**, **Columns** and **Monocle**. Each workspace *and* each monitor keeps its own layout; cycle with a shortcut and an on-screen label confirms the change.
- **Smart placement** of new windows: after the focused window, at the end or at the start of the layout order.
- **Floating windows** when it makes sense: dialogs, transient and fixed-size windows float automatically, plus a user-defined list of apps (by app id or `WM_CLASS`). Any window can be toggled floating/tiled with a shortcut.
- **Drag to swap**: drop a tiled window onto another to exchange their places.
- **Multi-monitor aware**: one layout per monitor; moving focus or swapping past the edge goes to the neighboring monitor.
- Apps that **resize themselves** after opening (common with Electron apps) are put back in their tile immediately.

### Resizing
- **Mouse**: every gap between tiled windows is a resize handle (↔ / ↕ cursor). Drag it and the windows on both sides follow live — any line of the layout, not just the first split.
- **Keyboard**: grow / shrink the focused window by a configurable step (Hyprland's `resizeactive`).

### Gaps
- **Inner gap** (between windows) and **outer gap** (to the screen edges), in pixels.
- **Smart gaps**: no gaps and no border when a single window is tiled (Hyprland's `no_gaps_when_only`).

### Borders
- **Gradients** with up to 10 colors and an angle, written exactly like Hyprland's `col.active_border`:
  `rgba(33ccffee) rgba(00ff99ee) 45deg`
- Separate **active** (focused) and **inactive** gradients.
- **Animated gradient** on the focused window (Hyprland's `borderangle` animation), with configurable speed.
- **Automatic corner detection**: the extension reads the pixels the app drew in each corner of its window and computes the exact rounding of each corner, so the border hugs square Qt/Electron windows and rounded libadwaita windows alike. Turn detection off to **force one rounding on every window** instead: rounder corners are cut away, corners the app rounded more are filled in with the color of its own edge, so all windows share the same shape and the border hugs them exactly.
- Configurable **thickness**, borders on floating windows on/off, and **active / inactive opacity** (Hyprland's `active_opacity` / `inactive_opacity`).

### Animations
- **Opening**: a new window stays invisible until it is in its tile, has drawn itself at that size and has its border ready — then it scales up from 80% around the tile's center while fading in.
- **Layout changes**: windows glide to their new place when another window opens, closes, minimizes, swaps or is resized.
- Configurable duration, and a switch to turn them off.

### Top bar icon
An icon in the top bar opens a menu to switch tiling on or off for the whole desktop and to open the preferences (it can be hidden in the preferences). `Super + Ctrl + T` does the same from the keyboard. To take a single window out of the layout — or put it back — use `Super + Ctrl + F` on it; the other windows re-tile around it.

### Preferences
A full GTK4 / libadwaita preferences window with:
- a **gradient editor**: one button per color stop, the angle, the raw Hyprland expression, and a **live animated preview** drawn with the same code as the real borders;
- a **custom color picker** (saturation/value field, hue, transparency, hex and a quick palette) in a popover that never gets clipped;
- a **shortcut recorder** that warns when a shortcut is already used by GNOME or by another extension;
- a **language selector** that switches the whole interface instantly;
- a **Restore defaults** button that puts every setting back to its original value (after a confirmation).

## Layouts

```text
Dwindle (default)            Master (left)              Grid                 Columns        Monocle
┌──────┬──────┐              ┌────────┬─────┐           ┌─────┬─────┐        ┌───┬───┬───┐  ┌───────────┐
│      │  2   │              │        │  2  │           │  1  │  2  │        │   │   │   │  │           │
│  1   ├──┬───┤              │   1    ├─────┤           ├─────┼─────┤        │ 1 │ 2 │ 3 │  │  focused  │
│      │3 │ 4 │              │ master ├─────┤           │  3  │  4  │        │   │   │   │  │  window   │
└──────┴──┴───┘              └────────┴─────┘           └─────┴─────┘        └───┴───┴───┘  └───────────┘
```

| Layout | How windows are placed | What can be resized |
| --- | --- | --- |
| **Dwindle** | Each new window splits the space left by the previous one, side by side when the space is wide, stacked when it is tall. 2 windows: left \| right. 3 windows: one on the full left side, two stacked on the right. | Every split line |
| **Master** | One (or more) master windows take a fixed share of the screen; the rest stack beside them. The master area can sit left, right, top, bottom or in the center (stack on both sides). | The master edge and every line between stacked windows |
| **Grid** | As square as possible, filled row by row; the last row stretches to fill. | Every line. Within a row, two neighbors trade width. Between rows, the whole row line moves — or, in a complete grid (2×2, 3×3…), only that column's piece, so each column gets its own heights; dragging a line within a row afterwards brings the rows back into alignment (the other windows glide back). |
| **Columns** | Every window gets a full-height column. | Every column line |
| **Monocle** | Every window fills the screen; focus decides which one shows. | — |

## Default keybindings

Defaults use `Super + Ctrl`, chosen not to collide with GNOME's own shortcuts. All of them can be changed in **Preferences → Shortcuts**, which also warns about conflicts with GNOME and with other installed extensions.

| Action | Shortcut |
| --- | --- |
| Focus window left / right / up / down | `Super + Ctrl + ←/→/↑/↓` |
| Swap with the neighbor (or move to the next monitor) | `Super + Ctrl + Shift + ←/→/↑/↓` |
| Close the focused window | `Super + Ctrl + Q` |
| Take the focused window out of the layout / put it back (the others re-tile) | `Super + Ctrl + F` |
| Next layout (current workspace and monitor) | `Super + Ctrl + Space` |
| Promote to master / first slot | `Super + Ctrl + Enter` |
| Grow / shrink the focused window | `Super + Ctrl + =` / `Super + Ctrl + -` |
| Turn tiling on / off for the whole desktop | `Super + Ctrl + T` |
| Rearrange layout: windows taken out of the layout come back and sizes return to the defaults, keeping the current layout | `Super + Ctrl + R` |

## Installation

### Requirements
- **GNOME Shell 51** (Wayland session)
- `make`, `node` + `npm` (to compile the TypeScript), `glib-compile-schemas`, and `zip` (only for `make pack`)

### From source

```bash
git clone --recurse-submodules https://github.com/augvic/tiling-my-gnome.git
cd tiling-my-gnome
make install
```

`make install` installs the npm dev dependencies, compiles TypeScript to JavaScript, compiles the GSettings schema and copies the extension to `~/.local/share/gnome-shell/extensions/tiling-my-gnome@augvic`.

On Wayland, GNOME Shell only discovers new extensions at login. **Log out and back in once**, then enable it:

```bash
make enable
```

### Updating, disabling, removing

```bash
make install     # after pulling changes (log out/in again to load the new code)
make disable     # turn it off immediately, no logout needed
make uninstall   # remove the installed files
```

## Configuration

Open the preferences with:

```bash
gnome-extensions prefs tiling-my-gnome@augvic
```

or from the **Extensions** app. The window has five pages:

| Page | Settings |
| --- | --- |
| **General** | Interface language, tiling on/off, top bar icon, default layout, where new windows go, focus new windows, drag to swap, inner/outer gaps, smart gaps, animations and their duration, restore all defaults |
| **Layouts** | Dwindle first-split ratio and split direction, master position / ratio / count, new window as master, resize step |
| **Borders** | Borders on/off, thickness, automatic corner detection (or one rounding forced on every window), borders on floating windows, active and inactive gradients, gradient animation and speed, active/inactive opacity |
| **Rules** | Dialogs always float, list of apps that always float |
| **Shortcuts** | Every keybinding, with conflict warnings |

Everything is stored in GSettings, so it can also be scripted:

```bash
SCHEMA=org.gnome.shell.extensions.tiling-my-gnome
DIR=~/.local/share/gnome-shell/extensions/tiling-my-gnome@augvic/schemas

gsettings --schemadir $DIR set $SCHEMA gaps-inner 10
gsettings --schemadir $DIR set $SCHEMA active-border "rgba(33ccffee) rgba(00ff99ee) 45deg"
gsettings --schemadir $DIR set $SCHEMA default-layout master
```

Accepted color forms in gradients: `rgba(rrggbbaa)`, `rgb(rrggbb)`, `rgba(r, g, b, a)`, `#rgb`, `#rrggbb`, `#rrggbbaa` and Hyprland's legacy `0xAARRGGBB`; the angle is written as `Ndeg` (0° = left → right, 90° = top → bottom).

## How it works

GNOME Shell extensions run inside the compositor process, so the extension talks directly to Mutter (GNOME's window manager) and Clutter (its scene graph).

**Tiling engine.** Windows are kept in ordered lists, one per *(workspace, monitor)*. When something changes — a window opens, closes, minimizes, moves to another workspace, a setting changes — the affected lists are marked dirty and re-arranged once on the next idle cycle, so a burst of events costs a single layout pass. A layout turns *N windows + an area* into *N rectangles* plus the **boundaries** between them; gaps are applied by growing the area by half an inner gap and shrinking every cell by the same half (plus the border thickness), which yields exact pixel spacing.

**Resizing.** Each boundary knows which windows sit on each side and which proportion it controls (a Dwindle split, the Master ratio or a pair of weights). Dragging a gap handle, dragging a window edge, or pressing grow/shrink all reduce to "move this boundary to position X", which updates that proportion only — the windows on both sides change, nothing else.

**Animations.** Before moving a window, the extension records where it *appears* to be. When Mutter applies the new geometry, the window actor is given a transform that puts it visually back where it was, and that transform is eased to identity — the window glides from old to new. New windows go through a reveal pipeline instead: GNOME's own opening/maximize animations are suppressed for them (through GNOME's `InjectionManager`, restored on disable) and the window stays invisible until it (1) is in its tile, (2) has stopped moving, (3) has painted at that size and (4) has its border ready, with a 1.2 s safety limit.

**Borders.** Each border is a ring drawn with Cairo in four thin strips placed *inside the window's own actor*, so it follows every move, workspace switch and animation for free and never repaints the whole window. To find the corner shape, the window is rendered offscreen around each corner (without the border on top), and the radius whose circle best matches the opaque pixels is chosen, per corner. With detection off, a small shader on each window's surface reshapes its corners to the configured radius: it cuts corners that are rounder and fills in the ones the app rounded more, using the detected radius to know where the app's own edge is. The focused border's gradient angle is rotated by a small timer when the animation is on.

**Input.** A handful of adapters translate the outside world into calls on the engine: Mutter/Shell signals (window created, focus changed, grab started/ended, workarea changed…), GNOME keybindings, and invisible reactive strips laid over the gaps for mouse resizing. They contain no tiling decisions of their own.

## Architecture

The code follows the [**Fractal Component Architecture (FCA)**](https://github.com/augvic/fractal-component-architecture) (included as a git submodule): the folder tree *is* the architecture. The repository root is the development level (build, tests, packaging); the software itself lives in `tiling_my_gnome/`. Every component is a folder with an `index.ts`, dependencies are received through constructors, and everything is wired in the two composition roots.

```text
tiling-my-gnome/                        ← development level: package.json, tsconfig.json, Makefile, tests/
└── tiling_my_gnome/                    ← the software
    ├── extension.ts                    ← composition root of the shell process (name required by GNOME)
    ├── prefs.ts                        ← composition root of the preferences process (name required by GNOME)
    ├── metadata.json  stylesheet.css  schemas/
    ├── logger/                         Logger
    ├── gradient_parser/                Hyprland color / gradient syntax
    ├── border_painter/                 draws the gradient ring with Cairo (shell and preferences preview)
    ├── configuration/                  GSettings → typed snapshot + change notifications
    ├── window_filter/                  window rules: what gets a border, what gets tiled
    ├── window_capture/                 reads the pixels a window drew (corners, readiness)
    ├── layout_indicator/               on-screen label when the layout changes
    ├── translator/                     system language (gettext) or the language picked in the preferences
    ├── tiler/                          the tiling engine
    │   ├── tile_groups/                ordered windows per (workspace, monitor)
    │   ├── layouts/                    layout registry + contract
    │   │   ├── dwindle/  master/  grid/  columns/  monocle/
    │   │   └── weighted_split/         weighted slices (master stack, columns)
    │   ├── gap_applier/                gap and border geometry
    │   ├── boundary_resizer/           "this line moved to X" → new proportions
    │   ├── neighbor_finder/            "which window is to the left?"
    │   └── window_placer/              the only place that moves/resizes windows
    │       ├── window_animator/        glides windows from old to new geometry
    │       └── window_reveal/          opening animation and its readiness checks
    ├── window_decorations/             borders + opacity
    │   ├── window_decoration/          one window's ring (four St.DrawingArea strips)
    │   │   └── corner_mask/            shader that forces the window's corners to one radius
    │   ├── corner_detector/            per-corner radius detection
    │   └── gradient_animator/          rotates the focused gradient
    ├── actions/                        one use case per shortcut
    │   ├── focus_direction/  swap_direction/  toggle_floating/  cycle_layout/
    │   ├── promote_master/  resize_ratio/  toggle_tiling/  retile/
    │   └── close_window/
    ├── keybindings/                    adapter: shortcut → action
    ├── shell_events/                   adapter: Mutter/Shell signals → engine and decorations
    ├── resize_handles/                 adapter: invisible strips over the gaps for mouse resizing
    └── preferences/                    GTK4 / libadwaita preferences window
        ├── row_factory/
        ├── general_page/  layouts_page/  rules_page/
        ├── decoration_page/
        │   └── gradient_editor/        colors, angle, expression, animated preview
        │       └── color_picker/       popover color picker
        └── keybindings_page/
            ├── shortcut_capture/
            └── conflict_finder/        warns when GNOME already uses a shortcut
```

One deliberate deviation from FCA: the composition roots are named `extension.ts` and `prefs.ts` instead of `index.ts`, because GNOME Shell requires those names.

## Development

```bash
npm install        # TypeScript + GNOME type definitions (@girs)
make typecheck     # tsc --noEmit, strict mode
make test          # builds, then runs the unit tests with gjs
make build         # compiles to build/tiling_my_gnome
make pack          # zip ready for extensions.gnome.org / sharing
make logs          # follow the extension's messages in the journal
make pot           # extract the translatable texts into po/tiling-my-gnome.pot
make po            # update every translation with new texts
```

**Unit tests** (`tests/run.js`, run with `gjs`) cover the parts that do not need a running shell: the gradient parser, all layouts (full area coverage and exact geometry), boundaries and resizing, gap math, neighbor search and the Cairo border painting.

**Integration testing** is done in a throwaway headless GNOME Shell. `tests/probe/` is a test-only extension that enables `Shell.Eval` in that session so a script can open apps, inspect window geometry and take screenshots — **never install it in a real session**. When running a nested shell, set `HOME` and the `XDG_*_HOME` variables *before* `dbus-run-session`, otherwise its dconf writes go to your real settings:

```bash
env HOME=$T/home XDG_CONFIG_HOME=$T/config XDG_DATA_HOME=$T/data \
    dbus-run-session -- gnome-shell --headless --wayland --virtual-monitor 1920x1080
```

## Translations

The whole interface — preferences, top bar menu, layout pop-up, shortcut recorder, color picker and error messages — is translated. By default it follows the **system language** through GNOME's native gettext support; **Preferences → General → Interface language** picks another one instead, applied instantly without touching the language of the rest of GNOME. English is the source language and the fallback.

| Language | File |
| --- | --- |
| English | built in |
| Portuguese (Brazil) | `tiling_my_gnome/po/pt_BR.po` |
| Portuguese (Portugal) | `tiling_my_gnome/po/pt.po` |
| Spanish | `tiling_my_gnome/po/es.po` |
| French | `tiling_my_gnome/po/fr.po` |
| Italian | `tiling_my_gnome/po/it.po` |
| Russian | `tiling_my_gnome/po/ru.po` |

`make build` compiles every `.po` file into `locale/<lang>/LC_MESSAGES/tiling-my-gnome.mo`, where GNOME (and the language selector) looks for them. A new language also needs an entry in the selector (`preferences/general_page/`) and in the `language` key of the GSettings schema.

**Adding or fixing a language:**

```bash
make pot                                                     # refresh the template from the code
msginit -i tiling_my_gnome/po/tiling-my-gnome.pot -l de -o tiling_my_gnome/po/de.po   # new language
# translate the msgstr lines, then:
make install
```

After changing texts in the code, `make po` adds the new strings (untranslated) to every language file.

## Known limitations

- Windows cannot be smaller than the app's minimum size; many windows in a small area may overlap.
- While a window glides, its content is slightly stretched (the app only redraws at the final size).
- Dwindle derives its splits from the window order; it does not keep a per-window split tree like Hyprland.
- Maximizing a window manually takes it out of the layout until it is restored.
- Only GNOME Shell 51 is supported for now.

## Credits

- Inspired by [Hyprland](https://hyprland.org/) — layouts, gradient border syntax and overall feel.
- Built on the [Fractal Component Architecture](https://github.com/augvic/fractal-component-architecture) by Augusto Viceli.
- Type definitions from [ts-for-gir / @girs](https://github.com/gjsify/ts-for-gir).

## License

Released under the [MIT License](LICENSE) © 2026 Augusto Viceli.
The [Fractal Component Architecture](https://github.com/augvic/fractal-component-architecture) submodule keeps its own license (CC BY 4.0).
