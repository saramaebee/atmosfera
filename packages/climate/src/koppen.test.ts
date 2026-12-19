import { describe, expect, it } from 'bun:test';
import { type ClimateNormals, classifyKoppen, describeKoppen, formatKoppen } from './koppen';
// Up to three Beck et al. (2023) cells per extended code, classified by the Python prototype.
// Elevation and range are stand-ins on the same side of each limit: WorldClim can't be redistributed.
import cells from './koppen.fixture.json';

const APR_SEP = [3, 4, 5, 6, 7, 8];

/** Southern mid-latitude place, mild, 100 mm every month, unless overridden. */
function place(overrides: Partial<ClimateNormals> = {}): ClimateNormals {
  return {
    latitude: -40,
    elevationM: 100,
    monthlyMeanTempC: [16, 16, 14, 12, 10, 8, 8, 8, 10, 12, 14, 15],
    monthlyPrecipMm: Array(12).fill(100),
    annualTempRangeC: 25,
    ...overrides,
  };
}

/** Rainfall by half-year, with April-September first. */
const rain = (aprSep: number, octMar: number) =>
  Array.from({ length: 12 }, (_, m) => (APR_SEP.includes(m) ? aprSep : octMar));

describe('classifyKoppen', () => {
  it('matches the Python prototype on sampled cells worldwide', () => {
    const wrong = cells.filter((c) => {
      const got = classifyKoppen({
        latitude: c.lat,
        elevationM: c.elevationM,
        monthlyMeanTempC: c.tempC,
        monthlyPrecipMm: c.precipMm,
        annualTempRangeC: c.rangeC,
      });
      return got.base !== c.base || got.extended !== c.extended;
    });
    expect(wrong).toEqual([]);
  });

  it('separates Cs from Cf with the s tag by the 40 mm limit', () => {
    expect(classifyKoppen(place({ monthlyPrecipMm: rain(200, 30) })).extended).toBe('Csb');
    expect(classifyKoppen(place({ monthlyPrecipMm: rain(200, 50) }))).toEqual({
      base: 'Cfb',
      tags: ['s'],
      extended: 'Cfbs',
    });
  });

  it('swaps summer and winter by hemisphere', () => {
    const wetAprSep = {
      monthlyMeanTempC: Array(12).fill(12),
      monthlyPrecipMm: rain(200, 10),
    };
    expect(classifyKoppen(place({ ...wetAprSep, latitude: -40 })).base).toBe('Csb');
    expect(classifyKoppen(place({ ...wetAprSep, latitude: 40 })).base).toBe('Cwb');
  });

  it('tags steady temperatures as coastal only outside the tropics', () => {
    expect(classifyKoppen(place({ annualTempRangeC: 17 })).extended).toBe('Cfbi');
    expect(classifyKoppen(place({ annualTempRangeC: 17.1 })).extended).toBe('Cfb');
    // Bogotá-like: steady because of latitude, mild because of altitude.
    expect(
      classifyKoppen(place({ latitude: 4.6, elevationM: 2600, annualTempRangeC: 12 })).extended,
    ).toBe('Cfbh');
  });

  it('ignores a season made of almost no rain in a desert', () => {
    const desert = (wettest: number) =>
      place({ monthlyPrecipMm: [wettest, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    expect(classifyKoppen(desert(2)).extended).toBe('BWk');
    expect(classifyKoppen(desert(3)).extended).toBe('BWkw');
  });

  it('calls dry high mountains tundra, not desert', () => {
    const cold = place({ monthlyMeanTempC: Array(12).fill(5), monthlyPrecipMm: Array(12).fill(1) });
    expect(classifyKoppen(cold).base).toBe('ET');
  });

  it('rejects missing months and non-finite values', () => {
    expect(() => classifyKoppen(place({ monthlyPrecipMm: [1, 2] }))).toThrow('12 monthly');
    expect(() => classifyKoppen(place({ elevationM: Number.NaN }))).toThrow('finite');
  });
});

describe('Köppen names', () => {
  it('separates tags from the base code', () => {
    expect(formatKoppen('Csb')).toBe('Csb');
    expect(formatKoppen('Cfbsi')).toBe('Cfb (s)(i)');
    expect(formatKoppen('ETw')).toBe('ET (w)');
    expect(describeKoppen('Cfbsi')).toBe('Oceanic, drier summers, coastal');
  });

  it('names every code the classifier produces worldwide', () => {
    for (const { extended } of cells) expect(describeKoppen(extended)).not.toBe('');
    expect(() => describeKoppen('Xyz')).toThrow('Unknown');
  });
});
