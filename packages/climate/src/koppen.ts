/**
 * Köppen-Geiger classification plus extra tags, based on Sarricolea et al.
 * (2017), "Climatic regionalisation of continental Chile", Journal of Maps.
 * https://doi.org/10.1080/17445647.2016.1259592
 *
 * Tags: s = drier summer, w = drier winter, h = high altitude, i = coastal.
 *
 * The paper covers only Chile and gives no number for s or w. These are ours:
 *  - s: driest summer month < 1/3 of the wettest winter month. w: the Cw test.
 *  - s also applies to Df, h to every C climate, and i only outside the tropics.
 *  - BW gets s/w only if its wettest month has DESERT_MIN_WET_MONTH_MM of rain.
 *  - Polar wins over arid, so dry high mountains are tundra rather than desert.
 *  - The extended code splits Aw into As/Aw by which half-year is driest.
 */

export interface ClimateNormals {
  /** Degrees, south negative. Decides which months are summer. */
  latitude: number;
  elevationM: number;
  /** Mean temperature per month, January first. */
  monthlyMeanTempC: number[];
  /** Total precipitation per month, January first. */
  monthlyPrecipMm: number[];
  /** Hottest month's mean daily high minus coldest month's mean daily low (BIO7). */
  annualTempRangeC: number;
}

export type KoppenTag = 's' | 'w' | 'h' | 'i';

export interface KoppenClass {
  /** Standard code, e.g. `Cfb`. As and Aw are both `Aw`, as in most published maps. */
  base: string;
  tags: KoppenTag[];
  /** Code with tags appended, e.g. `Cfbsi`. */
  extended: string;
}

const HIGH_ALTITUDE_M = 1000;
const COASTAL_MAX_RANGE_C = 17;
const TROPIC_LATITUDE = 23.5;
/** Tuned against the Chile map with Beck et al. (2023); re-tune for other data. */
const DESERT_MIN_WET_MONTH_MM = 3;

const APR_SEP = [3, 4, 5, 6, 7, 8];
const OCT_MAR = [9, 10, 11, 0, 1, 2];

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function classifyKoppen(normals: ClimateNormals): KoppenClass {
  const { latitude, elevationM, annualTempRangeC } = normals;
  const temp = normals.monthlyMeanTempC;
  const precip = normals.monthlyPrecipMm;
  if (temp.length !== 12 || precip.length !== 12) {
    throw new Error('Köppen classification needs 12 monthly temperatures and precipitation totals');
  }
  // NaN fails every comparison below, which would look like a valid code.
  if (![latitude, elevationM, annualTempRangeC, ...temp, ...precip].every(Number.isFinite)) {
    throw new Error('Köppen classification needs finite inputs');
  }

  const south = latitude < 0;
  const summer = (south ? OCT_MAR : APR_SEP).map((m) => precip[m]!);
  const winter = (south ? APR_SEP : OCT_MAR).map((m) => precip[m]!);
  const summerDriest = Math.min(...summer);
  const winterDriest = Math.min(...winter);
  const drierSummer = summerDriest < Math.max(...winter) / 3;
  const drySummer = summerDriest < 40 && drierSummer;
  const dryWinter = !drySummer && winterDriest < Math.max(...summer) / 10;

  const base = baseCode(temp, precip, sum(summer), sum(winter), drySummer, dryWinter);

  const temperate = base.startsWith('C');
  const desert = base.startsWith('BW');
  const seasonal =
    (desert && Math.max(...precip) >= DESERT_MIN_WET_MONTH_MM) || /^(BS|E|Cf|Df)/.test(base);
  const tags: KoppenTag[] = [];
  if (seasonal && drierSummer && !dryWinter) tags.push('s');
  if (seasonal && dryWinter) tags.push('w');
  if (temperate && elevationM >= HIGH_ALTITUDE_M) tags.push('h');
  if (
    (temperate || base.startsWith('BS')) &&
    Math.abs(latitude) > TROPIC_LATITUDE &&
    annualTempRangeC <= COASTAL_MAX_RANGE_C
  ) {
    tags.push('i');
  }

  const stem = base === 'Aw' && summerDriest < winterDriest ? 'As' : base;
  return { base, tags, extended: stem + tags.join('') };
}

function baseCode(
  temp: number[],
  precip: number[],
  summerTotal: number,
  winterTotal: number,
  drySummer: boolean,
  dryWinter: boolean,
): string {
  const mean = sum(temp) / 12;
  const hottest = Math.max(...temp);
  const coldest = Math.min(...temp);
  const annual = sum(precip);

  if (hottest < 10) return hottest > 0 ? 'ET' : 'EF';

  const seasonOffset = summerTotal >= 0.7 * annual ? 280 : winterTotal >= 0.7 * annual ? 0 : 140;
  const aridity = 20 * mean + seasonOffset;
  if (annual < aridity) return `B${annual < aridity / 2 ? 'W' : 'S'}${mean >= 18 ? 'h' : 'k'}`;

  if (coldest >= 18) {
    const driest = Math.min(...precip);
    if (driest >= 60) return 'Af';
    return driest >= 100 - annual / 25 ? 'Am' : 'Aw';
  }

  const group = coldest > 0 ? 'C' : 'D';
  const moisture = drySummer ? 's' : dryWinter ? 'w' : 'f';
  return group + moisture + heatLetter(temp, hottest, coldest);
}

function heatLetter(temp: number[], hottest: number, coldest: number): string {
  if (hottest >= 22) return 'a';
  if (temp.filter((t) => t > 10).length >= 4) return 'b';
  return coldest < -38 ? 'd' : 'c';
}

const BASE_NAMES: Record<string, string> = {
  Af: 'Tropical rainforest',
  Am: 'Tropical monsoon',
  As: 'Tropical savanna, dry summer',
  Aw: 'Tropical savanna, dry winter',
  BWh: 'Hot desert',
  BWk: 'Cold desert',
  BSh: 'Hot semi-arid',
  BSk: 'Cold semi-arid',
  Csa: 'Hot-summer Mediterranean',
  Csb: 'Warm-summer Mediterranean',
  Csc: 'Cold-summer Mediterranean',
  Cwa: 'Humid subtropical, dry winter',
  Cwb: 'Subtropical highland',
  Cwc: 'Cold subtropical highland',
  Cfa: 'Humid subtropical',
  Cfb: 'Oceanic',
  Cfc: 'Subpolar oceanic',
  Dsa: 'Hot-summer continental, dry summer',
  Dsb: 'Warm-summer continental, dry summer',
  Dsc: 'Subarctic, dry summer',
  Dsd: 'Severe-winter subarctic, dry summer',
  Dwa: 'Hot-summer continental, dry winter',
  Dwb: 'Warm-summer continental, dry winter',
  Dwc: 'Subarctic, dry winter',
  Dwd: 'Severe-winter subarctic, dry winter',
  Dfa: 'Hot-summer continental',
  Dfb: 'Warm-summer continental',
  Dfc: 'Subarctic',
  Dfd: 'Severe-winter subarctic',
  ET: 'Tundra',
  EF: 'Ice cap',
};

const TAG_NAMES: Record<string, string> = {
  s: 'drier summers',
  w: 'drier winters',
  h: 'high altitude',
  i: 'coastal',
};

/** A and E codes have two letters, the rest three; anything after that is a tag. */
function splitCode(extended: string): { stem: string; tags: string[] } {
  const length = /^[AE]/.test(extended) ? 2 : 3;
  return { stem: extended.slice(0, length), tags: [...extended.slice(length)] };
}

/** `Cfbsi` → `Cfb (s)(i)`, so a tag can't be mistaken for part of the base code. */
export function formatKoppen(extended: string): string {
  const { stem, tags } = splitCode(extended);
  return tags.length === 0 ? stem : `${stem} ${tags.map((t) => `(${t})`).join('')}`;
}

/** `Cfbsi` → `Oceanic, drier summers, coastal`. */
export function describeKoppen(extended: string): string {
  const { stem, tags } = splitCode(extended);
  const names = [BASE_NAMES[stem], ...tags.map((t) => TAG_NAMES[t])];
  if (names.some((name) => !name)) throw new Error(`Unknown Köppen code: ${extended}`);
  return names.join(', ');
}
