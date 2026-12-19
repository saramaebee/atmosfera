import { describe, expect, it } from 'bun:test';
import {
  CLIMATE_DIVERSITY,
  CONTINENTS,
  completeCountryList,
  continentMap,
  countryMaps,
  rankByDiversity,
  resolveCountries,
} from './diversity';
import { describeKoppen } from './koppen';

const country = (name: string, base: string[], extended: string[]) => ({
  name,
  codes: [] as string[],
  continent: 'Asia' as const,
  base: Object.fromEntries(base.map((c) => [c, 1])),
  extended: Object.fromEntries(extended.map((c) => [c, 1])),
});

describe('rankByDiversity', () => {
  it('ranks by standard types, then tagged types, then name', () => {
    const ranked = rankByDiversity([
      country('Tagged', ['ET'], ['ET', 'ETs', 'ETw']),
      country('B', ['ET', 'EF'], ['ET', 'EF']),
      country('A', ['ET', 'EF'], ['ET', 'EF']),
      country('C', ['ET', 'EF'], ['ET', 'ETs', 'EF']),
    ]);
    expect(ranked.map((c) => c.name)).toEqual(['C', 'A', 'B', 'Tagged']);
  });
});

describe('country lists', () => {
  const named = (name: string, ...codes: string[]) => ({
    ...country(name, ['ET'], ['ET']),
    codes,
  });
  const world = [
    named('Chile', 'CL', 'CHL'),
    named('China', 'CN', 'CHN'),
    named('Democratic Republic of the Congo', 'CD', 'COD'),
    named('Guinea', 'GN', 'GIN'),
    named('Guinea-Bissau', 'GW', 'GNB'),
    named('North Korea', 'KP', 'PRK'),
    named('Republic of the Congo', 'CG', 'COG'),
    named('São Tomé and Principe', 'ST', 'STP'),
    named('South Korea', 'KR', 'KOR'),
    named('United Kingdom', 'GB', 'GBR'),
    named('United States of America', 'US', 'USA'),
  ];
  const names = (list: string) => resolveCountries(list, world).countries.map((c) => c.name);

  it('finds names, codes, aliases and unique fragments, without repeats', () => {
    expect(names('chile, U.S., uk, SAO TOME, guinea, guinea bissau, DRC, CHL,,')).toEqual([
      'Chile',
      'United States of America',
      'United Kingdom',
      'São Tomé and Principe',
      'Guinea',
      'Guinea-Bissau',
      'Democratic Republic of the Congo',
    ]);
  });

  it('reports ambiguous and unknown names and never picks one', () => {
    const result = resolveCountries('korea, congo, Narnia, !!!', world);
    expect(result.countries).toEqual([]);
    expect(result.unknown).toEqual(['Narnia', '!!!']);
    expect(result.ambiguous).toEqual([
      { input: 'korea', matches: ['North Korea', 'South Korea'] },
      { input: 'congo', matches: ['Democratic Republic of the Congo', 'Republic of the Congo'] },
    ]);
  });

  it('completes the last name and skips listed countries', () => {
    expect(completeCountryList('chi', world)).toEqual(['Chile', 'China']);
    expect(completeCountryList('Chile, chi', world)).toEqual(['Chile, China']);
    expect(completeCountryList('', world)).toHaveLength(world.length);
  });

  it('shortens earlier names to codes to fit 100 characters', () => {
    const long =
      'Democratic Republic of the Congo, United States of America, São Tomé and Principe';
    expect(completeCountryList(`${long}, republic of`, world)).toEqual([
      'CD, US, ST, Republic of the Congo',
    ]);
  });
});

describe('generated diversity data', () => {
  it('has usable countries on every continent', () => {
    const { countries, minimumAreaKm2 } = CLIMATE_DIVERSITY;
    expect(minimumAreaKm2).toBeGreaterThan(0);
    expect(new Set(countries.map((c) => c.continent))).toEqual(new Set(CONTINENTS));
    expect(new Set(countries.map((c) => c.name)).size).toBe(countries.length);
    for (const { base, extended } of countries) {
      for (const shares of [base, extended]) {
        // A tiny country keeps only its largest type, so the total can be far below 100.
        const total = Object.values(shares).reduce((a, b) => a + b, 0);
        expect(total).toBeGreaterThan(0);
        expect(total).toBeLessThan(100.5);
        for (const code of Object.keys(shares)) expect(describeKoppen(code)).not.toBe('');
      }
    }
  });

  it('finds every country by its own name', () => {
    for (const country of CLIMATE_DIVERSITY.countries) {
      expect(resolveCountries(country.name, CLIMATE_DIVERSITY.countries).countries).toEqual([
        country,
      ]);
    }
  });

  it('has a map for every country that shows every listed type', () => {
    for (const { name, base } of CLIMATE_DIVERSITY.countries) {
      const maps = countryMaps(name);
      const drawn = new Set<number>();
      for (const m of maps) {
        expect(m.cells.length).toBe(m.width * m.height);
        for (const cell of m.cells) drawn.add(cell);
      }
      drawn.delete(0);
      drawn.delete(1);
      const wanted = Object.keys(base).map((_, i) => i + 2);
      expect({ name, drawn: [...drawn].sort((a, b) => a - b) }).toEqual({ name, drawn: wanted });
    }
  });

  it('has a map for every continent with only known types', () => {
    for (const name of CONTINENTS) {
      const { width, height, cells, codes } = continentMap(name);
      expect(cells.length).toBe(width * height);
      expect(Math.max(...new Set(cells.map((c) => c & 63)))).toBeLessThan(codes.length + 2);
      for (const code of codes) expect(describeKoppen(code)).not.toBe('');
    }
  });
});
