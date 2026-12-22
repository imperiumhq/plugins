# Themes

A theme changes how the panel looks for everyone, without running any code. It is one `imperium.json` plus the files it points at: a stylesheet, fonts, a logo. Because nothing in it can run, a theme is always safe to install.

```sh
bunx create-imperium-plugin my-theme --theme
cd my-theme
bun install
bun run pack
```

Then install the `.imp` in **Admin, Themes**.

- [What a theme can set](#what-a-theme-can-set)
- [tweaks](#tweaks)
- [tokens](#tokens)
- [fonts](#fonts)
- [logo](#logo)
- [css](#css)
- [Who sees which theme](#who-sees-which-theme)
- [Worked example: Midnight](#worked-example-midnight)
- [Checklist](#checklist)

## What a theme can set

```json
{
  "id": "acme.midnight",
  "name": "Midnight",
  "version": "1.0.0",
  "kind": "theme",
  "engine": ">=0.5.0-beta.2",
  "author": { "name": "Acme", "url": "https://example.net" },
  "description": "Ink blue at night, crisp paper by day.",
  "icon": "logo.svg",
  "tweaks": { "sidebar": "floating", "radius": "round" },
  "tokens": {
    "light": { "accent": "#3355ff", "bg": "#f6f7fb" },
    "dark": { "accent": "#6d8cff", "bg": "#0a0d16" }
  },
  "fonts": [{ "family": "Acme Sans", "file": "fonts/acme-sans.woff2", "weight": "100 900" }],
  "css": "theme.css",
  "logo": "logo.svg"
}
```

| Field | |
|---|---|
| `id`, `name`, `version`, `engine`, `author`, `description`, `icon` | Same as for plugins, see [manifest.md](manifest.md) |
| `kind` | Always `theme` |
| `tweaks` | Defaults for the Customize panel |
| `tokens` | Colors for light and dark |
| `fonts` | Font files to load |
| `css` | A stylesheet for anything the rest cannot reach |
| `logo` | Replaces the Imperium mark in the sidebar |

A theme may not have `permissions`, `network`, `client`, `server` or `settings`. `validate` tells you if one slipped in.

Start with `tweaks` and `tokens`. They cover most of what people want, they survive panel updates, and they stay correct in every layout. Reach for `css` last.

## tweaks

Everything in the panel's **Customize** panel can be given a default by your theme.

```json
"tweaks": { "sidebar": "floating", "radius": "round", "icons": "phosphor", "timeline": "line" }
```

| Key | Values | Panel default |
|---|---|---|
| `icons` | lucide, tabler, phosphor, phosphor-duotone, phosphor-fill, solar-linear, solar-duotone, heroicons, iconoir, mingcute, hugeicons, fontawesome, fontawesome-regular, reicon | lucide |
| `layout` | side, top | side |
| `sidebar` | classic, rail, floating, minimal, dual, glass, inset, dark | classic |
| `sideWidth` | narrow, normal, wide | normal |
| `sidePos` | left, right | left |
| `active` | fill, bar, text, tint, solid | fill |
| `transition` | none, fade, slide, blur, scale | slide |
| `speed` | fast, normal, relaxed | normal |
| `switcher` | glide, slide, instant | glide |
| `density` | compact, cozy, roomy | cozy |
| `radius` | sharp, subtle, default, round, soft | default |
| `border` | hairline, none, strong, dashed | hairline |
| `shadow` | flat, soft, lifted | soft |
| `edges` | on, off | on |
| `glass` | off, frost, clear | off |
| `background` | plain, dots, grid, mesh, aurora, grain | plain |
| `accent` | blue, cobalt, teal, emerald, orange, rose, graphite | blue |
| `font` | geist, inter, manrope, jakarta, dyslexic | geist |
| `mono` | geist, jetbrains, plex | geist |
| `console` | paper, white, dark, midnight | paper |
| `timeline` | dither, halftone, gradient, line, bars, stepped, heat, scatter | dither |
| `cpu` | matrix, spark, bars, ring, pulse | matrix |
| `memory` | ticks, bar, blocks, ring | ticks |
| `network` | mirror, lines, area | mirror |

Values are strings. Anything else fails validation with the list of what is allowed.

These are defaults, not locks. When a theme is applied, the panel sets each of your tweaks only where the user still has the panel default (or the value a previous theme set). Anything a person changed themselves stays as they left it. Switching away from your theme puts your values back to the panel defaults, again leaving the person's own choices alone.

Accent tokens and the `accent` tweak do not mix. Your `accent`, `accent-deep` and `accent-tint` tokens are used while the person's accent is still the panel default. If they pick another accent in Customize, their pick wins. So set accent tokens or the `accent` tweak, not both.

## tokens

Tokens are the panel's colors. Give a set for `light`, for `dark`, or both.

```json
"tokens": {
  "light": { "accent": "#3355ff", "bg": "#f6f7fb", "surface": "#ffffff", "ink": "#121521" },
  "dark": { "accent": "#6d8cff", "bg": "#0a0d16", "surface": "#121624", "ink": "#e8ebf4" }
}
```

| Token | Used for |
|---|---|
| `accent` | Primary buttons, links, focus rings, toggles, the active sidebar item |
| `accent-deep` | Accent on hover and pressed, and accent text on tinted backgrounds |
| `accent-tint` | Soft accent backgrounds |
| `bg` | The page behind everything |
| `surface` | Cards and sheets |
| `inset` | Fields and recessed areas inside cards |
| `well` | The deepest fills: tracks, bars, hover rows |
| `line` | Hairlines and dividers |
| `edge` | Stronger borders, like the edge of a toggle |
| `ink` | Main text |
| `ink-2` | Secondary text. Keep it readable: this is the lightest text the panel uses for anything people need to read |
| `ink-3` | Placeholders and decoration only |
| `good`, `warn`, `bad` | Status: running, needs attention, failed |

Values must be colors the browser understands: `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `oklch()`, `oklab()`, `lab()`, `lch()` or `color-mix()`. Validation allows other plain CSS values, but the panel ignores a token that is not a color, and ignores token names it does not know.

How the two sets combine:

- Tokens you leave out keep the panel's own value for that mode.
- If you give no `dark` set at all, dark mode uses the accents from `light`. A `dark` set without accent keys keeps the panel's own accent. Every other token has no fallback between modes, so a light `bg` never leaks into dark mode.
- Plugins see your tokens too. Sandboxed plugin pages get them as `--imp-*` variables, so plugins match your theme without knowing about it.

Check contrast in both modes. `ink-2` on `surface` and on `inset` should reach 4.5:1. White text on `accent` should too, because primary buttons put it there.

## fonts

```json
"fonts": [
  { "family": "Acme Sans", "file": "fonts/acme-sans.woff2", "weight": "100 900" },
  { "family": "Acme Sans", "file": "fonts/acme-sans-italic.woff2", "weight": "100 900", "style": "italic" },
  { "family": "Acme Mono", "file": "fonts/acme-mono.woff2", "weight": "400" }
]
```

| Field | |
|---|---|
| `family` | Letters, digits, spaces, `-` and `_`, up to 64 characters |
| `file` | A `.woff2`, `.woff`, `.ttf` or `.otf` in the package. Prefer `.woff2` |
| `weight` | `400`, `bold`, or a range like `100 900` for variable fonts. Defaults to `100 900` |
| `style` | `normal` or `italic`. Defaults to `normal` |

Up to 16 files. The panel loads them with `font-display: swap`, so text shows straight away in the fallback font.

The panel picks roles by name:

- the first family with `mono` or `code` in its name becomes the monospace font (console, ids, paths)
- the first other family becomes the main font

Like accents, your fonts are used while the person's `font` and `mono` choices are still the panel defaults. If a theme ships no fonts, the `font` and `mono` tweaks apply as usual. Fonts are only applied to the panel itself. Sandboxed plugin frames get the font names but cannot load your files, so they fall back to the system font.

Only ship fonts whose license lets you redistribute them.

## logo

```json
"logo": "logo.svg"
```

An image in the package: `.svg`, `.png`, `.webp`, `.avif`, `.jpg`, `.jpeg` or `.gif`. It replaces the Imperium mark at the top of the sidebar, next to the panel's name. It is drawn 26 pixels tall and at most four times as wide, so a square or a short wordmark works best. Make sure it reads on both light and dark sidebars.

If the admin has uploaded their own logo in Admin, Settings, theirs wins.

## css

For what tokens and tweaks cannot reach.

```json
"css": "theme.css"
```

```css
:root[data-theme="dark"] .sheet {
  box-shadow: 0 0 0 1px var(--color-line);
}

.kbd {
  font-family: var(--font-mono);
}
```

**Where it sits.** Your stylesheet is placed in its own cascade layer, `imperium-theme`, which comes after the panel's own layers. A plain rule of yours beats the panel's layered rules at the same specificity, without `!important`. Inline styles and the few rules the panel keeps outside layers (the root variables) still win, so set colors with `tokens`, not by redefining variables in CSS.

**Hooks.** `:root[data-theme="light"]` and `:root[data-theme="dark"]` select the mode. Stable class names worth targeting are `.sheet` (cards), `.btn`, `.btn-primary`, `.chrome-bar` (the top bar) and `.kbd`. Other class names can change between panel versions, so keep your selectors short and check your theme after updating the panel.

**Files.** `url()` takes a relative path to a font or image in your package, relative to the stylesheet:

```css
.sheet {
  background-image: url(img/grain.png);
}
```

**What is refused.** The server checks the stylesheet on install and refuses the package, with a message naming the problem, if it has:

- `@import`, `@charset`, `@namespace` or `@document`
- a `url()` that is not a relative path inside the package: no `https:`, `data:`, `//`, leading `/`, `..` past the package root, `?` or `#`
- `image-set()`, `image()`, `src()` or `cross-fade()`
- `expression()`, `javascript:`, `vbscript:`, `-moz-binding` or `behavior:`
- HTML such as `</style>` or `<!--`
- CSS escapes used to hide any of the above
- an unclosed comment, or unbalanced braces or quotes
- more than 512 KB

`@media`, `@supports`, `@font-face`, `@keyframes` and `@layer` are fine.

**What the panel strips.** The browser checks again before it applies the cleaned copy. It removes comments, drops any `@import`, `@charset` or `@namespace`, turns `expression()`, `image-set()`, `src()`, `javascript:`, `behavior:` and `-moz-binding` into something inert, and replaces any `url()` that does not resolve inside your package's files with `none`. If the result still does not parse cleanly (unbalanced braces, say), the whole stylesheet is left out and admins see "The theme CSS could not be read, so it was left out." Your tokens, tweaks, fonts and logo still apply.

Keep in mind that your CSS applies to every page and every user. Avoid hiding things people need, and never use CSS to hide a warning.

## Who sees which theme

In **Admin, Themes**:

- Each installed theme has a switch. A theme that is on can be picked by anyone.
- **Default theme** chooses what everyone sees unless they pick something else. "Imperium" means no theme.

In **Account, Appearance**, under **Panel theme**, each person can choose "Panel default", any theme that is on, or plain Imperium. That choice is saved with their other Customize settings in their browser.

Turning a theme off also stops it being the default. People who had picked it go back to the default.

## Worked example: Midnight

The repo has a complete theme in [`examples/midnight-theme`](../examples/midnight-theme). It gives the panel a deep ink blue at night and a cool paper white by day, with a floating sidebar and rounder corners.

```
midnight-theme/
  imperium.json
  logo.svg
  theme.css
```

**Tweaks.** A floating sidebar, round corners, Phosphor icons and the line style for the activity timeline:

```json
"tweaks": { "sidebar": "floating", "radius": "round", "icons": "phosphor", "timeline": "line" }
```

**Tokens.** A full set for each mode, so nothing from the panel's warm greys shows through:

```json
"tokens": {
  "light": {
    "accent": "#3355ff",
    "accent-deep": "#2140d9",
    "accent-tint": "#e8ecff",
    "bg": "#f6f7fb",
    "surface": "#ffffff",
    "inset": "#f3f5fa",
    "well": "#e9ecf4",
    "line": "#e3e6ee",
    "edge": "#cfd4e1",
    "ink": "#121521",
    "ink-2": "#4f566b",
    "ink-3": "#808aa3"
  },
  "dark": {
    "accent": "#6d8cff",
    "accent-deep": "#a9bbff",
    "accent-tint": "#1a2246",
    "bg": "#0a0d16",
    "surface": "#121624",
    "inset": "#0e121e",
    "well": "#1b2133",
    "line": "#1f2638",
    "edge": "#2d3651",
    "ink": "#e8ebf4",
    "ink-2": "#a3abc2",
    "ink-3": "#6c7592"
  }
}
```

`good`, `warn` and `bad` are left alone, so status colors stay the ones people already know.

In dark mode `accent-deep` is lighter than `accent`, not darker. It is used for hover and for accent text on tinted backgrounds, and on a dark page that needs to go lighter to stand out.

**CSS.** Three small rules. A hairline around cards in dark mode, where a shadow alone would vanish against the blue black page; a translucent top bar; and monospace keyboard hints:

```css
:root[data-theme="dark"] .sheet {
  box-shadow: 0 0 0 1px var(--color-line);
}

:root[data-theme="dark"] .chrome-bar {
  background: color-mix(in srgb, var(--page) 80%, transparent);
}

.kbd {
  font-family: var(--font-mono);
}
```

**Logo.** `logo.svg` is a rounded square in the accent blue with a white mark, used both as the theme's `icon` in Admin, Themes and as the sidebar `logo`.

**Try it.**

```sh
cd examples/midnight-theme
bun ../../cli/imperium-plugin.ts validate .
bun ../../cli/imperium-plugin.ts pack .
```

Install `acme.midnight-1.0.0.imp` in Admin, Themes, turn it on, and pick it as the default.

## Checklist

- `validate` passes.
- Light and dark both look finished, including a server's console and the Admin pages.
- `ink-2` text is readable on `surface` and `inset` in both modes.
- The logo reads on both sidebars.
- Check at 390 pixels wide.
- Fonts are licensed for redistribution.
- No `!important` unless you truly need it.
