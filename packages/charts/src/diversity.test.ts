import { describe, expect, it } from 'bun:test';
import { BORDER_RIGHT, type ClimateDiversity } from '@atmosfera/climate';
import { renderCountryClimatesSvg, renderDiversityRankingSvg } from './diversity';
import { svgToPng } from './raster';
import { DARK_THEME, KOPPEN_COLORS, LIGHT_THEME } from './theme';

const source: ClimateDiversity = {
  source: 'Test data.',
  minimumAreaKm2: 500,
  countries: [
    { name: 'Flat', codes: [], continent: 'Asia', base: { Cfa: 100 }, extended: { Cfa: 100 } },
    {
      name: 'A & B',
      codes: [],
      continent: 'Asia',
      base: { Cfb: 60, ET: 40 },
      extended: { Cfb: 59.95, Cfbsi: 0.05, ET: 40 },
    },
  ],
};

const ranking = (theme = DARK_THEME) =>
  renderDiversityRankingSvg('Climate diversity in Asia', source.countries, source, theme);

describe('renderDiversityRankingSvg', () => {
  it('lists countries in rank order, escaped', () => {
    const svg = ranking();
    expect(svg).toContain('A &amp; B');
    expect(svg).toContain('at least 500 km²');
    expect(svg.indexOf('A &amp; B')).toBeLessThan(svg.indexOf('>Flat<'));
  });

  it('renders dark by default and light on request', () => {
    expect(renderDiversityRankingSvg('', source.countries, source)).toContain(
      `fill="${DARK_THEME.bg}"`,
    );
    expect(ranking(LIGHT_THEME)).toContain(`fill="${LIGHT_THEME.bg}"`);
  });
});

describe('renderDiversityRankingSvg with a continent map', () => {
  it('draws borders and a key for the colors on the map only', () => {
    const map = {
      width: 2,
      height: 1,
      codes: ['Cfb', 'ET', 'EF'],
      cells: new Uint8Array([2 + BORDER_RIGHT, 3]),
      note: 'A note',
    };
    const svg = renderDiversityRankingSvg('', source.countries, source, DARK_THEME, map);
    expect(svg).toContain(`<path d="M0 0h1v1h-1z" fill="${KOPPEN_COLORS.Cfb}" />`);
    expect(svg).toContain('<path d="M1 0v1"');
    expect(svg).toContain('>Tundra<');
    expect(svg).not.toContain('>Ice cap<');
    expect(svg).toContain('A note');
  });
});

describe('renderCountryClimatesSvg', () => {
  it('names each type and does not round a tiny share to zero', () => {
    const svg = renderCountryClimatesSvg(source.countries[1]!, source, []);
    expect(svg).toContain('Cfb (s)(i)');
    expect(svg).toContain('Oceanic, drier summers, coastal');
    expect(svg).toContain('&lt;0.1%');
    expect(svgToPng(svg).length).toBeGreaterThan(0);
  });

  it('colors the map like the bars and grays out what is not listed', () => {
    const map = { width: 4, height: 1, cells: new Uint8Array([0, 1, 2, 3]) };
    const svg = renderCountryClimatesSvg(source.countries[1]!, source, [map]);
    expect(svg).toContain(`<path d="M1 0h1v1h-1z" fill="${DARK_THEME.naColor}" />`);
    expect(svg).toContain(`<path d="M2 0h1v1h-1z" fill="${KOPPEN_COLORS.Cfb}" />`);
    expect(svg).toContain(`<path d="M3 0h1v1h-1z" fill="${KOPPEN_COLORS.ET}" />`);
    expect(svg).toContain('Made with atmosfera');
  });
});
