# Me&Me brand kit

## The mark: Rising

An **M** whose left half is the past and whose right half is today. The past is quiet, the present is lit and taller, and the gap between them is the product: you, measured against you.

It is also a small chart with two peaks, so it reads as growth without any extra shape.

| File | Use |
|---|---|
| `logo-lime.svg` | Primary app icon: graphite mark on a lime tile. |
| `logo-dark.svg` | For dark surfaces that need a tile: lime mark on graphite. |
| `mark.svg` | The mark alone. Inherits `currentColor`; the past half is drawn at 40% opacity. |
| `../favicon.svg` | Browser tab icon (same as `logo-lime.svg`). |

Regenerate every PNG and SVG with `node tools/make-icons.js`.

## Construction

- 64-unit grid. Tile corner radius 14.4 (22.5%).
- Strokes are 7 units with round caps and joins.
- Past half: stem top at y 32, valley at (29, 44). Present half: peak at y 16, a **1 : 2** ratio to the past peak. Both halves share the valley point, so the join reads as one stroke changing tone.
- The whole mark is scaled to 94% and optically centred, so every point sits inside the 80% safe zone that circular icon masks keep.

## Colour

| Role | Value |
|---|---|
| Lime (tile, present half on dark) | `#c3ec3b` |
| Graphite (tile on dark, mark on lime) | `#0b0c10` / `#0b0c0f` |
| Past half on lime | graphite at 42% |
| Past half on graphite | `#566074` |
| Ampersand in the wordmark | lime on dark, `#4d7a00` on light |

## Wordmark

`Me&Me` in Inter Tight Bold, tracking -5%, with the ampersand in lime. The lockup sets the mark at the cap height of the "M" in the wordmark, with a gap equal to half the mark's width.

## Rules

- **Minimum size:** 16px for the tile, 12px for the bare mark.
- **Clear space:** at least one stem width (7 units of 64, about 11%) on every side.
- **Never:** recolour the past half lime, swap the halves, rotate or skew the mark, add shadows or gradients, or place the bare mark on a background that cuts its contrast below 3:1. Use the tile instead.
