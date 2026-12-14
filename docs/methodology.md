# Methodology

The full method text is written in Task 11. This file holds the Design section now so the color checks are on record.

## Design

The page uses the house kit from the Peak Business Calculator: warm paper, near-black ink, Source Serif 4 and IBM Plex Sans, one brick accent (`#9c2f1f`). Fonts and D3 are served from `site/vendor/`. The page makes no request to another site.

### Class colors

Both map views use the same five classes. They run from pale to brick, the highest loss. The ramp is one hue, so lightness carries the order. The other fills are:

- Too few to call: a light neutral.
- No claims paid: white with a thin border (`--none-edge`).
- Not available: a hatch, never a fill.

In dark mode the ramp runs from dim to bright, so the highest class is still the most visible against the dark page.

| Token | Light | Dark |
|---|---|---|
| `--k0` | `#f0e2c9` | `#3b362c` |
| `--k1` | `#e6bd92` | `#5c4636` |
| `--k2` | `#d68c63` | `#86533f` |
| `--k3` | `#bd5c3c` | `#b8644a` |
| `--k4` | `#9c2f1f` | `#e07a62` |
| `--few` | `#e4e4de` | `#2c2b27` |
| `--none` | `#ffffff` | `#16150f` |
| `--none-edge`, `--na` | `#8a8478` | `#7a7468` |

Print always uses the light colors.

### Checks (2026-12-13)

Contrast is the WCAG ratio against the page color (`#f6f1e7` light, `#16150f` dark). Color difference is CIELAB distance (delta E) between neighboring classes. Color-vision checks use the Machado 2009 simulation at full severity.

- Light ramp against paper: 1.14, 1.55, 2.39, 3.92, 6.57. The two palest classes sit close to the paper, so the map (Task 7) must draw each county with a thin outline in the paper color, and the legend swatches carry a border.
- Dark ramp against paper: 1.52, 2.08, 2.89, 4.32, 6.21.
- Lightness is strictly ordered in both modes, so the order reads without hue.
- Neighboring classes differ by delta E 16 to 22 in light mode and 12 to 19 in dark mode with normal vision.
- Under protanopia, deuteranopia and tritanopia, neighbors differ by delta E 13.6 to 23.5 in light mode and 9.1 to 21.0 in dark mode. Lightness stays in order in all three.
- Too few to call against the palest class: delta E 11.2 in light mode, 6.9 in dark mode. The dark pair is close. The legend and the hover text name the class, and the map outline keeps shapes apart, so color is never the only signal.
- The no-claims border (`#8a8478`) has contrast 3.30 against the light page and 3.94 against the dark page. The hatch lines use the same colors.
- Brick on paper is 6.57 in light mode and the dark accent is 6.21, both above the 4.5 needed for text.

No text is set in a class color. Every class is also named in the legend and in the hover text.
