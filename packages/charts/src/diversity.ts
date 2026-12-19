import {
  BORDER_BELOW,
  BORDER_RIGHT,
  type ClimateDiversity,
  type ContinentMap,
  type CountryClimates,
  type CountryMap,
  describeKoppen,
  formatKoppen,
  rankByDiversity,
} from '@atmosfera/climate';
import * as d3 from 'd3';
import { type ChartTheme, DARK_THEME, KOPPEN_COLORS } from './theme';

const WIDTH = 1000;
const PAD = 40;
const HEADER = 116;
const FOOTER = 52;
const COUNTRY_ROW = 30;

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Naming a real font first: resvg looks up bare `sans-serif` again for every label,
// which took seconds on macOS.
function text(
  x: number,
  y: number,
  content: string,
  opts: { size: number; fill: string; weight?: number; anchor?: string },
): string {
  return `<text x="${x}" y="${y}" font-size="${opts.size}" font-weight="${opts.weight ?? 400}" fill="${opts.fill}" text-anchor="${opts.anchor ?? 'start'}" font-family="Arial, sans-serif">${escapeXml(content)}</text>`;
}

/** Horizontal bar, square at the baseline and rounded at the data end. */
function bar(x: number, y: number, width: number, height: number, fill: string): string {
  const r = Math.min(4, width);
  return `<path d="M${x},${y}h${width - r}a${r},${r} 0 0 1 ${r},${r}v${height - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${r - width}z" fill="${fill}" />`;
}

function frame(
  title: string,
  subtitle: string,
  bodyHeight: number,
  source: ClimateDiversity,
  theme: ChartTheme,
  body: string,
  width = WIDTH,
): string {
  const height = HEADER + bodyHeight + FOOTER;
  const credit = `${source.source} Tags are approximate, based on Sarricolea et al. (2017).`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${theme.bg}" />
  ${text(PAD, 42, title, { size: 24, weight: 700, fill: theme.text })}
  ${text(PAD, 66, subtitle, { size: 14, fill: theme.muted })}
  ${body}
  ${text(PAD, height - 20, credit, { size: 12, fill: theme.muted })}
  ${text(width - PAD, height - 20, 'Made with atmosfera', { size: 12, weight: 700, fill: theme.text, anchor: 'end' })}
</svg>`;
}

export function renderDiversityRankingSvg(
  title: string,
  countries: CountryClimates[],
  source: ClimateDiversity,
  theme: ChartTheme = DARK_THEME,
  map?: ContinentMap,
): string {
  const rankingWidth = map ? 760 : WIDTH;
  const rows = rankByDiversity(countries).map((c) => ({
    name: c.name,
    base: Object.keys(c.base).length,
    tagged: Object.keys(c.extended).length,
  }));
  // SVG can't measure text; 8px is a safe width per character at size 15.
  const left = PAD + Math.max(110, 14 + 8 * Math.max(0, ...rows.map((r) => r.name.length)));
  const x = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (r) => Math.max(r.base, r.tagged)) ?? 1])
    .range([0, rankingWidth - left - PAD - 40]);
  // A whole continent gets tighter rows, so Discord shrinks the image less.
  const rowHeight = rows.length > 25 ? 28 : 38;
  const thickness = rowHeight - 12;

  const legend = `<rect x="${PAD}" y="84" width="14" height="14" rx="2" fill="${theme.bar}" />
  ${text(PAD + 22, 96, 'Standard types', { size: 14, fill: theme.text })}
  <rect x="${PAD + 150}" y="84" width="14" height="14" rx="2" fill="${theme.barSoft}" />
  ${text(PAD + 172, 96, 'Extra types when tags are counted', { size: 14, fill: theme.text })}`;

  const bars = rows
    .map((r, i) => {
      const y = HEADER + i * rowHeight + (rowHeight - thickness) / 2;
      const mid = y + thickness / 2 + 5;
      const baseEnd = x(r.base);
      const narrow = baseEnd < 30;
      // Splitting a small type by tag can push every piece under the minimum, so
      // tagged can be the smaller count.
      // 2px gap between the two segments; the base bar is square where they meet.
      const extra =
        r.tagged > r.base
          ? `<rect x="${left}" y="${y}" width="${baseEnd}" height="${thickness}" fill="${theme.bar}" />
  ${bar(left + baseEnd + 2, y, x(r.tagged) - baseEnd - 2, thickness, theme.barSoft)}`
          : bar(left, y, baseEnd, thickness, theme.bar);
      return `${text(left - 14, mid, r.name, { size: 15, weight: 600, fill: theme.text, anchor: 'end' })}
  ${extra}
  ${text(left + (narrow ? baseEnd / 2 : baseEnd - 8), mid, String(r.base), { size: 14, weight: 700, fill: theme.barText, anchor: narrow ? 'middle' : 'end' })}
  ${text(left + x(Math.max(r.base, r.tagged)) + 10, mid, String(r.tagged), { size: 14, fill: theme.muted })}`;
    })
    .join('\n  ');

  const side = map && continentPanel(map, rankingWidth, theme);
  return frame(
    title,
    `Köppen climate types that cover at least ${source.minimumAreaKm2} km² of a country, or are its largest`,
    Math.max(rows.length * rowHeight, side?.height ?? 0),
    source,
    theme,
    `${legend}\n  ${bars}\n  ${side?.svg ?? ''}`,
    map ? rankingWidth + CONTINENT_WIDTH + PAD : WIDTH,
  );
}

/** Color of a code's standard type: tags share it, because 30 colors is already a lot. */
function koppenColor(code: string, theme: ChartTheme): string {
  const base = code.startsWith('As') ? 'Aw' : code.slice(0, /^[AE]/.test(code) ? 2 : 3);
  return KOPPEN_COLORS[base] ?? theme.naColor;
}

/** A climate map scaled to fit a box, at its top center. One path per color. */
function mapPanel(
  map: CountryMap,
  codes: string[],
  theme: ChartTheme,
  box: { x: number; y: number; width: number; height: number },
): string {
  const paths: string[] = [];
  const type = (x: number, y: number) => map.cells[y * map.width + x]! & (BORDER_RIGHT - 1);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; ) {
      const value = type(x, y);
      const start = x;
      while (x < map.width && type(x, y) === value) x++;
      if (value) paths[value] = `${paths[value] ?? ''}M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  }
  const scale = Math.min(box.width / map.width, box.height / map.height);
  const left = box.x + (box.width - map.width * scale) / 2;
  let borders = '';
  map.cells.forEach((cell, i) => {
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    if (cell & BORDER_RIGHT) borders += `M${x + 1} ${y}v1`;
    if (cell & BORDER_BELOW) borders += `M${x} ${y + 1}h1`;
  });
  const shapes = paths.map((d, value) => {
    const code = codes[value - 2];
    return `<path d="${d}" fill="${code ? koppenColor(code, theme) : theme.naColor}" />`;
  });
  return `<g transform="translate(${left},${box.y}) scale(${scale})" shape-rendering="crispEdges">${shapes.join('')}<path d="${borders}" stroke="${theme.bg}" stroke-width="1" /></g>`;
}

const CONTINENT_WIDTH = 600;

/** A continent map with its color key underneath, in two columns. */
function continentPanel(map: ContinentMap, left: number, theme: ChartTheme) {
  const top = 84;
  const mapHeight = Math.min(map.height, (map.height * CONTINENT_WIDTH) / map.width);
  const seen = new Set(map.cells.map((cell) => cell & (BORDER_RIGHT - 1)));
  const key = [
    ...map.codes
      .filter((_, i) => seen.has(i + 2))
      .map((code) => ({
        color: koppenColor(code, theme),
        code,
        // Standard Aw covers As too, so its dry season can be either half of the year.
        label: code === 'Aw' ? 'Tropical savanna' : describeKoppen(code),
      })),
    ...(seen.has(1)
      ? [{ color: theme.naColor, code: '', label: 'No data, or too small to count' }]
      : []),
  ];
  const perColumn = Math.ceil(key.length / 2);
  const keyTop = top + mapHeight + 32;
  const items = key.map(({ color, code, label }, i) => {
    const x = left + Math.floor(i / perColumn) * (CONTINENT_WIDTH / 2);
    const y = keyTop + (i % perColumn) * 22;
    return `<rect x="${x}" y="${y - 11}" width="14" height="14" rx="2" fill="${color}" />
  ${text(x + 22, y, code, { size: 13, weight: 700, fill: theme.text })}
  ${text(x + (code ? 60 : 22), y, label, { size: 13, fill: theme.text })}`;
  });
  const noteTop = keyTop + perColumn * 22 + 8;
  return {
    svg: [
      mapPanel(map, map.codes, theme, {
        x: left,
        y: top,
        width: CONTINENT_WIDTH,
        height: mapHeight,
      }),
      ...items,
      ...(map.note ? [text(left, noteTop, map.note, { size: 12, fill: theme.muted })] : []),
    ].join('\n  '),
    height: noteTop - HEADER + 8,
  };
}

const MAP_WIDTH = 480;
const MIN_MAP_HEIGHT = 460;
const INSET = 120;

export function renderCountryClimatesSvg(
  country: CountryClimates,
  source: ClimateDiversity,
  maps: CountryMap[],
  theme: ChartTheme = DARK_THEME,
): string {
  const rows = Object.entries(country.extended).sort((a, b) => b[1] - a[1]);
  const codes = Object.keys(country.base);
  const left = PAD + 440;
  const barSpace = 260;
  const x = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (r) => r[1]) ?? 1])
    .range([0, barSpace]);
  const thickness = 16;
  const firstRow = HEADER - 24;

  const list = rows
    .map(([code, share], i) => {
      const y = firstRow + i * COUNTRY_ROW + (COUNTRY_ROW - thickness) / 2;
      const mid = y + thickness / 2 + 5;
      const width = Math.max(2, x(share));
      const label = share < 0.1 ? '<0.1%' : `${share.toFixed(1)}%`;
      return `${text(PAD, mid, formatKoppen(code), { size: 14, weight: 700, fill: theme.text })}
  ${text(PAD + 100, mid, describeKoppen(code), { size: 14, fill: theme.text })}
  ${bar(left, y, width, thickness, koppenColor(code, theme))}
  ${text(left + width + 8, mid, label, { size: 13, fill: theme.muted })}`;
    })
    .join('\n  ');

  const mapLeft = left + barSpace + 80;
  const bodyHeight = Math.max(rows.length * COUNTRY_ROW, MIN_MAP_HEIGHT);
  const [main, ...insets] = maps;
  const panels: string[] = [];
  if (main) {
    const spare = bodyHeight - 56 - (insets.length ? INSET + 16 : 0);
    panels.push(
      mapPanel(main, codes, theme, { x: mapLeft, y: firstRow, width: MAP_WIDTH, height: spare }),
    );
    const scale = Math.min(MAP_WIDTH / main.width, spare / main.height);
    let y = firstRow + main.height * scale + 16;
    const insetsWidth = insets.length * (INSET + 24) - 24;
    insets.forEach((m, i) => {
      const x = mapLeft + (MAP_WIDTH - insetsWidth) / 2 + i * (INSET + 24);
      panels.push(mapPanel(m, codes, theme, { x, y, width: INSET, height: INSET }));
    });
    if (insets.length) y += INSET + 16;
    if (maps.some((m) => m.cells.includes(1))) {
      y += 12;
      panels.push(
        `<rect x="${mapLeft}" y="${y - 10}" width="12" height="12" rx="2" fill="${theme.naColor}" />`,
        text(mapLeft + 20, y, 'No data, or too small to count', { size: 12, fill: theme.muted }),
      );
    }
    if (insets.length) {
      const note = 'Small maps are not to the same scale';
      panels.push(
        text(mapLeft + MAP_WIDTH, y, note, { size: 12, fill: theme.muted, anchor: 'end' }),
      );
    }
  }

  return frame(
    `Climates of ${country.name}`,
    `${codes.length} standard Köppen type${codes.length === 1 ? '' : 's'}, ${rows.length} with tags. Bars show share of the country's area. Colors show the standard type.`,
    bodyHeight,
    source,
    theme,
    [list, ...panels].join('\n  '),
    mapLeft + MAP_WIDTH + PAD,
  );
}
