# UI kit

A sandboxed page starts as an empty frame. `@imperiumpanel/sdk/ui` is what makes it look like the rest of the panel: the same type, buttons, fields, lists and colors, in light and dark, with whatever theme the admin picked.

You do not have to install anything. In a sandbox the stylesheet and the three custom elements are already loaded before your `render` runs. Import from `@imperiumpanel/sdk/ui` for the `h` helper and for types:

```ts
import { h } from '@imperiumpanel/sdk/ui'
```

Trusted plugins get the same kit. Their `render` functions draw into a container with the `imp-kit` class, the theme variables and `data-mode`, and the kit's styles only apply inside it, so a plugin looks the same whether it is trusted or not and never restyles the rest of the panel. A trusted plugin may also use the panel's own classes and Vue components. See [client.md](client.md#imperiumvue).

## h

A tiny helper for making elements, so you do not need a framework.

```ts
const save = h('button', { class: 'imp-btn imp-btn-primary', onclick: () => imperium.toast('Saved') }, 'Save')
root.append(h('div', { class: 'imp-stack' }, h('h1', {}, 'Hello'), save))
```

```ts
h(tag, props?, ...children)
```

- `class` sets the class name.
- `on...` with a function adds an event listener (`onclick`, `oninput`, `onsubmit`, `onchange`).
- A prop the element already has, given a value that is not a string, is set as a property (`checked: true`, `disabled: true`, `options: [...]`).
- Anything else is set as an attribute. `true` sets an empty attribute. `false`, `null` and `undefined` are skipped.
- Children can be elements, strings, arrays of them, or `null`, `false` and `undefined`, which are skipped.

It returns the element with the right type, so `h('input', {})` is an `HTMLInputElement`.

You can use any framework you like instead (Preact, Svelte, Vue, Lit). Bundle it into your single client file. The classes below work with all of them.

## Type

`h1`, `h2` and `h3` are styled to match panel headings. Use one `h1` at the top of a page, `h2` for section titles.

| Class | |
|---|---|
| `imp-h1`, `imp-h2`, `imp-h3` | Heading styles on any element |
| `imp-muted` | Secondary text, `--imp-ink-2` |
| `imp-small` | 12.5px |
| `imp-mono` | Monospace, for ids, paths and code |
| `imp-good`, `imp-warn`, `imp-bad` | Status text colors |

## Layout

| Class | |
|---|---|
| `imp-stack` | Vertical stack with a 12px gap |
| `imp-inline` | Row with an 8px gap that wraps |
| `imp-grow` | Takes the remaining width in a row |

## Sheets and lists

A sheet is the panel's card. A list puts dividers between rows.

```ts
h(
  'div',
  { class: 'imp-sheet' },
  h('div', { class: 'imp-sheet-head' }, h('h2', {}, 'Backups')),
  h(
    'div',
    { class: 'imp-list' },
    h('div', { class: 'imp-row' }, h('div', { class: 'imp-grow' }, h('div', { class: 'imp-row-title' }, 'Nightly'), h('div', { class: 'imp-row-sub' }, '2.1 GB, today at 03:00'))),
    h('div', { class: 'imp-row' }, h('div', { class: 'imp-grow' }, h('div', { class: 'imp-row-title' }, 'Before update'), h('div', { class: 'imp-row-sub' }, '2.0 GB, yesterday'))),
  ),
)
```

| Class | |
|---|---|
| `imp-sheet` | Card surface with the theme's card radius |
| `imp-sheet-head` | Header row inside a sheet, 48px tall, with a divider |
| `imp-sheet-body` | 16px padding |
| `imp-inset` | A recessed area inside a sheet |
| `imp-list` | Rows with dividers |
| `imp-row` | One row, 44px minimum |
| `imp-row-title`, `imp-row-sub` | Main line and the line under it |

Widgets are already inside a card, so draw a list or rows straight into `root` rather than another sheet.

## Buttons

```ts
h('button', { class: 'imp-btn' }, 'Cancel')
h('button', { class: 'imp-btn imp-btn-primary' }, 'Save')
```

| Class | |
|---|---|
| `imp-btn` | The quiet default |
| `imp-btn-primary` | Accent. One per view |
| `imp-btn-dark` | Ink colored, for a strong secondary action |
| `imp-btn-danger` | Destructive actions |
| `imp-btn-ghost` | No background until hover |
| `imp-icon-btn` | Square, for an icon only button. Give it an `aria-label` |

Disabled buttons fade and stop reacting.

## Fields

```ts
h('label', { class: 'imp-label' }, 'Player', h('input', { class: 'imp-field', placeholder: 'Player name' }))
h('label', { class: 'imp-label' }, 'Note', h('textarea', { class: 'imp-field' }))
```

| Class | |
|---|---|
| `imp-field` | Inputs and textareas. Textareas grow to 84px and resize vertically |
| `imp-label` | A label with its field under it |

Forms submit normally, so `onsubmit` with `e.preventDefault()` works and Enter submits. Always add a handler: the frame may not open other pages, and the panel stops a plugin whose frame leaves its page.

## Small things

| Class | |
|---|---|
| `imp-dot` | A 6px status dot. Color it with `style` or a status class |
| `imp-spin` | A small spinner in the accent color |
| `imp-empty`, `imp-empty-title`, `imp-empty-body` | The parts of an empty state, if you build one by hand |

## imp-toggle

A switch that matches the panel's.

```ts
const toggle = h('imp-toggle', { checked: true, label: 'Ask before deleting' })
toggle.addEventListener('change', () => imperium.storage.set('confirmDelete', toggle.checked))
```

| | |
|---|---|
| `checked` | Attribute or property |
| `disabled` | Attribute |
| `label` | The accessible name. Always set one |
| `change` event | Fires when the user flips it |

## imp-select

A dropdown that matches the panel's, with keyboard support. Use it instead of a native `select`, which looks different on every system.

```ts
const pick = h('imp-select', { options: [{ value: 'day', label: 'Every day' }, { value: 'week', label: 'Every week' }], value: 'week' })
pick.addEventListener('change', () => imperium.toast(`Picked ${pick.value}`))
```

| | |
|---|---|
| `options` | Property with `{ value, label }[]`, or the `options` attribute as JSON |
| `value` | Property or attribute. Defaults to the first option |
| `change` event | Fires when the user picks something |

## imp-empty

What to show when there is nothing yet.

```ts
h('imp-empty', { heading: 'No notes yet', body: 'Write the first one above.' })
```

`heading` is the short line, `body` the one under it. Keep both to a sentence.

## Tokens

Every class above is built on the theme variables, so they follow the admin's theme and the user's light or dark choice without you doing anything. When you need a color for something custom, like a chart, use the same variables:

```ts
h('div', { style: 'height:4px;border-radius:2px;background:var(--imp-accent)' })
```

The full list is in [client.md](client.md#theme-tokens). Avoid hard coded colors: they will look wrong in one of the two modes, or under a theme.

## Writing for the panel

The panel has a few habits. Following them makes a plugin feel built in:

- Sentence case everywhere: "Save note", not "Save Note".
- Plain words. "Could not reach the server", not "Error 503".
- Status is text with a small colored icon or dot, never a colored pill.
- One primary button per view.
- No glows, gradients on text, or heavy shadows.
- Check your page at 390px wide and in dark mode.
