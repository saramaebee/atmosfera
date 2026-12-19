// Computed once, offline; the bot never classifies a grid. Method: docs/climate-diversity.md
import { inflateSync } from 'node:zlib';
import continents from './continent-maps.json';
import maps from './country-maps.json';
import data from './diversity.json';

export const CONTINENTS = [
  'Africa',
  'Asia',
  'Europe',
  'North America',
  'Oceania',
  'South America',
] as const;

export interface CountryClimates {
  name: string;
  /** ISO codes, when the country has any. */
  codes: string[];
  continent: (typeof CONTINENTS)[number];
  /** Percent of the country's area per standard Köppen code, largest first. */
  base: Record<string, number>;
  /** The same, per code with tags. */
  extended: Record<string, number>;
}

export interface ClimateDiversity {
  /** Credit line for the chart. */
  source: string;
  /**
   * Types covering less land than this in a country are left out, except its
   * largest, so a tiny country has one type and not zero. Flat, so size doesn't matter.
   */
  minimumAreaKm2: number;
  countries: CountryClimates[];
}

// The inferred JSON type has a different set of keys for every country.
export const CLIMATE_DIVERSITY = data as unknown as ClimateDiversity;

/** One landmass of a country, seen from above its middle at true relative area. */
export interface CountryMap {
  width: number;
  height: number;
  /** Row by row: 0 = not this country, 1 = no data or too small to count, n + 2 = nth key of `base`. */
  cells: Uint8Array;
}

const inflate = (cells: string) => new Uint8Array(inflateSync(Buffer.from(cells, 'base64')));

/** The main landmass, then up to three far-off ones, each at its own scale. Computed with the ranking. */
export function countryMaps(name: string): CountryMap[] {
  const stored = (maps as Record<string, { width: number; height: number; cells: string }[]>)[name];
  return (stored ?? []).map((m) => ({ ...m, cells: inflate(m.cells) }));
}

/** Cell flags on a continent map: the next cell right, or below, is another country. */
export const BORDER_RIGHT = 64;
export const BORDER_BELOW = 128;

/** Like a {@link CountryMap}, but cells index `codes` and can carry border flags. */
export interface ContinentMap extends CountryMap {
  codes: string[];
  /** What the map leaves out or adds compared with the ranking. */
  note?: string;
}

export function continentMap(name: CountryClimates['continent']): ContinentMap {
  const stored: { width: number; height: number; codes: string[]; cells: string; note?: string } =
    continents[name];
  return { ...stored, cells: inflate(stored.cells) };
}

/** Most standard types first. Tagged types only break ties: they are approximate. */
export function rankByDiversity(countries: CountryClimates[]): CountryClimates[] {
  const count = (shares: Record<string, number>) => Object.keys(shares).length;
  return [...countries].sort(
    (a, b) =>
      count(b.base) - count(a.base) ||
      count(b.extended) - count(a.extended) ||
      a.name.localeCompare(b.name),
  );
}

// Common abbreviations that are not ISO codes.
const ALIASES: Record<string, string> = { uk: 'GB', uae: 'AE', drc: 'CD' };

/** "São Tomé" and "sao tome" compare equal, as do "U.S." and "us". */
const key = (s: string) =>
  s
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

function matchCountry(input: string, countries: CountryClimates[]): CountryClimates[] {
  const wanted = key(input);
  if (!wanted) return [];
  const named = countries.filter((c) => key(c.name) === wanted);
  if (named.length) return named;
  const code = ALIASES[wanted] ?? wanted.toUpperCase();
  const coded = countries.filter((c) => c.codes.includes(code));
  return coded.length ? coded : countries.filter((c) => key(c.name).includes(wanted));
}

export interface ResolvedCountries {
  countries: CountryClimates[];
  unknown: string[];
  ambiguous: { input: string; matches: string[] }[];
}

/** Look up a comma-separated list of names or ISO codes. Never guesses between matches. */
export function resolveCountries(list: string, countries: CountryClimates[]): ResolvedCountries {
  const found = new Set<CountryClimates>();
  const result: ResolvedCountries = { countries: [], unknown: [], ambiguous: [] };
  for (const input of list.split(',').map((s) => s.trim())) {
    if (!input) continue;
    const [first, ...others] = matchCountry(input, countries);
    if (!first) result.unknown.push(input);
    else if (others.length)
      result.ambiguous.push({ input, matches: [first, ...others].map((c) => c.name) });
    else found.add(first);
  }
  result.countries = [...found];
  return result;
}

// Discord's autocomplete limits.
const MAX_CHOICES = 25;
const MAX_CHOICE_LENGTH = 100;

/** Autocomplete for the last name in a comma-separated list, keeping the earlier ones. */
export function completeCountryList(list: string, countries: CountryClimates[]): string[] {
  const parts = list.split(',').map((s) => s.trim());
  const last = key(parts.pop() ?? '');
  const earlier = parts.filter(Boolean);
  const listed = resolveCountries(earlier.join(','), countries);
  const complete = !listed.unknown.length && !listed.ambiguous.length;

  return countries
    .filter((c) => !listed.countries.includes(c) && key(c.name).includes(last))
    .sort(
      (a, b) =>
        Number(key(b.name).startsWith(last)) - Number(key(a.name).startsWith(last)) ||
        a.name.localeCompare(b.name),
    )
    .map((c) => {
      const full = [...earlier, c.name].join(', ');
      if (full.length <= MAX_CHOICE_LENGTH || !complete) return full;
      // Ten names rarely fit, so shorten the earlier ones to their codes.
      return [...listed.countries.map((e) => e.codes[0] ?? e.name), c.name].join(', ');
    })
    .filter((choice) => choice.length <= MAX_CHOICE_LENGTH)
    .slice(0, MAX_CHOICES);
}
