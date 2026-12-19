# Climate diversity: how the ranking is made

`/climate-diversity` counts how many Köppen climate types each country or large territory has. This page covers where the numbers come from, which rules are standard and which are ours, and how far to trust them.

## In short

1. Split the world's land into squares of about 1 km.
2. Give each square a Köppen climate code from its monthly temperature and rain, averaged over 1991–2020.
3. Add tags for things the standard code leaves out: dry seasons, altitude and coastal climates.
4. For each country, count the types that cover at least 500 km².

The ranking uses the **standard** codes. The tagged count is shown next to it and only breaks ties, because the tag rules are approximate.

This was done once, offline, and the result is saved in `packages/climate/src/diversity.json`. The bot only reads that file.

## Data

| What | Source | Period | Grid |
| --- | --- | --- | --- |
| Monthly temperature and rain | [Beck et al. (2023)](https://www.gloh2o.org/koppen/) | 1991–2020 | 0.01° (~1.1 km) |
| Elevation | [WorldClim 2.1](https://www.worldclim.org/data/worldclim21.html) | – | 30″ (~0.9 km) |
| Yearly temperature range (BIO7) | WorldClim 2.1 | 1970–2000 | 30″ |
| Borders and continents | [Natural Earth](https://www.naturalearthdata.com/) 1:50m | – | – |

Beck has no elevation or daily highs and lows, so those come from WorldClim, using the WorldClim square nearest to each Beck square. They are used only for the `h` and `i` tags, so **the standard codes rest on Beck's climate data alone**. 

**About 1% of land is left out of both counts**, almost always because Beck's climate file has no rain value there. It is mostly land below sea level (around the Caspian Sea, parts of the Netherlands, the Qattara Depression in Egypt) and some islands, including the Galápagos. On small islands the missing share can be much larger.

**Licenses:** Beck's data can be reused with credit. Natural Earth is public domain. WorldClim is free for non-commercial use but can't be redistributed without permission, so none of its data is in this repo, only counts and area shares worked out with it.

## Standard codes

T = monthly mean temperature in °C, P = monthly rain in mm. Summer is April–September north of the equator and October–March south of it. The rules are checked in this order:

| Group | Rule |
| --- | --- |
| **E** polar | Hottest month below 10 °C. `ET` if it is above 0 °C, otherwise `EF` |
| **B** arid | Yearly rain below 20 × mean T + 280 (if ≥70% of rain falls in summer), + 0 (if ≥70% in winter) or + 140 (otherwise). `BW` below half of that, otherwise `BS`. `h` if mean T ≥ 18 °C, otherwise `k` |
| **A** tropical | Coldest month ≥ 18 °C. `Af` if every month has ≥ 60 mm, `Am` if the driest month has ≥ 100 − yearly rain ÷ 25, otherwise `Aw` |
| **C** temperate | Coldest month above 0 °C |
| **D** continental | Everything else |

C and D then get two more letters:

- **Rain:** `s` if the driest summer month has under 40 mm and under ⅓ of the wettest winter month. `w` if the driest winter month has under ⅒ of the wettest summer month. Otherwise `f`. If both fit, `s` wins.
- **Heat:** `a` if the hottest month is ≥ 22 °C. `b` if at least four months are above 10 °C. `d` if the coldest month is below −38 °C. Otherwise `c`.

This gives the same 30 types Beck uses. Two choices differ between published versions of Köppen:

- **Polar is checked before arid.** Beck does the reverse. We follow the published map of Chile, which shows the dry high Andes as tundra rather than desert. It mostly affects cold, dry mountains and plateaus.
- **C and D split at 0 °C**, not −3 °C.

## Tags

The tags come from [Sarricolea et al. (2017)](https://doi.org/10.1080/17445647.2016.1259592), a climate map of Chile. The paper covers only Chile and gives no exact limits for `s` and `w`, so part of this is our own.

| Tag | Meaning | Our rule | Applies to |
| --- | --- | --- | --- |
| `s` | drier summers | Driest summer month under ⅓ of the wettest winter month, and `w` doesn't fit | `B`, `Cf`, `Df`, `E` |
| `w` | drier winters | The standard `w` test above | `B`, `E` (in `C` and `D` it is already a standard letter) |
| `h` | high altitude | 1,000 m or higher | `C` |
| `i` | coastal | Hottest month's average daily high minus coldest month's average daily low is ≤ 17 °C | `BS` and `C`, outside the tropics |

Tags stack, so `Cfb (s)(i)` is an oceanic climate with drier summers, near the coast.

What we added that the paper doesn't have:

- **A number for `s`.** It is the standard dry-summer test without the 40 mm limit. With the limit it could never apply to `Cf`, though the Chile map has `Cf` areas with an `s` tag.
- **`s` on `Df`**, and **`h` on all `C` climates** instead of only `Cs`.
- **No `i` in the tropics** (within 23.5° of the equator). Temperatures there are steady because of latitude, not the sea.
- **`Aw` is split into `As` and `Aw`** by which half of the year has the driest month. This happens only in the tagged count.
- **Deserts need some rain to have a season.** `BW` gets `s` or `w` only if its wettest month has at least 3 mm. We tried 0 to 10 mm, and 3 matched the Chile map best.

## Counting by country

- **A type counts if it covers at least 500 km².** This drops specks made by a few stray squares. It is a flat area because a percentage is stricter on big countries: 0.05% of Brazil is about 4,300 km², but only about 90 km² in Uruguay. The 500 is our choice, not from a paper.
- **A country's largest type always counts**, so independent countries smaller than 500 km² show 1 rather than 0.
- **Area is real area.** Squares shrink towards the poles, and the count allows for that.
- **Order:** most standard types, then most tagged types, then alphabetical.

### What counts as a country

We use Natural Earth's list: every independent country, plus each territory it lists separately that has at least 500 km² of land with climate data. That makes 201 places. It has side effects:

- **Borders follow who controls the land, not who legally owns it.** Crimea is counted with Russia. Taiwan, Kosovo, Western Sahara, Somaliland, Northern Cyprus and Palestine are listed separately. This is the source's choice and not a political statement by this project.
- **Seven territories are ranked on their own:** Greenland, Puerto Rico, Hong Kong, New Caledonia, French Polynesia, the Falkland Islands and the Faroe Islands. They are not counted in the country they belong to. Smaller ones, such as Guam and Bermuda, are left out.
- **Overseas areas drawn as part of a country count towards it.** France includes French Guiana, and the United States includes Hawaii and Alaska.
- **Each country is on one continent.** All of Russia counts as Europe, and all of Turkey as Asia. Maldives is placed in Asia, and Mauritius and Seychelles in Africa, because Natural Earth gives them no continent.

Six countries are missing because Beck's file has no complete climate data there: Cabo Verde, Maldives, Marshall Islands, Nauru, Seychelles and Tuvalu. Kiribati rests on a single square, so its result means very little.

## The maps

A single country or a whole continent also gets a map. A list of countries does not.

- **Colors are the ones Beck et al. publish**, one per standard type. Tagged types share the color of their standard type, so the bars and the map match.
- **A neutral shade marks land with no data, or with a type too small to be listed.** Every other color is in the list or the key.
- **Sizes are true.** Each map uses an equal-area projection centered on the land it shows.
- **Far-off land gets its own small map**, such as Alaska, Hawaii or French Guiana, at its own scale. At most three are drawn, and only if they have at least 500 km² of land with data.

- **Continent maps show the countries ranked on that continent**, with two exceptions. Europe stops at 62°E so that Russia doesn't shrink everything else, and South America includes French Guiana, which is counted with France. A note under the map says so.

The maps were made from the same 1 km squares as the ranking, picked out at a coarser spacing for larger areas. They are saved in `country-maps.json` and `continent-maps.json` in `packages/climate/src/`.

## How good is it?

| Check | Result |
| --- | --- |
| Standard codes against Beck's own finished 1991–2020 map, worldwide | **92.9%** of squares match |
| The same, ignoring squares that differ only because we put polar before arid | 93.1% match |
| Full tagged codes against the published Chile map | **50%** match exactly |
| Standard part of the code against the Chile map | 69% match |
| First letter only against the Chile map | 88% match |

**The standard codes are solid.** By continent, the match with Beck's map runs from 91% (Asia) to 96% (Oceania). Most remaining differences are between neighbouring types, such as `Dsc` and `Dfc`.

**The tagged codes are a rough guide.** The Chile map has many finely split classes, so one wrong letter counts as a miss. It also uses older data (1950–2000) and rules the paper doesn't fully spell out. Some of our rules were chosen to match this map better, so 50% is not an independent test.

## Limits

- **Big countries have an advantage.** They have more room for different climates. This is a count, not a score adjusted for size.
- **Counts move with the minimum.** Types near 500 km² come and go with a small change, so a difference of one or two is not meaningful, above all in the tagged count.
- **Tags are least certain outside Chile**, where most of them have never been tested. We had no similar map to check them against elsewhere.
- **Two periods are mixed.** The `i` tag uses 1970–2000 temperatures, while everything else uses 1991–2020.
- **1 km hides small climates**, such as narrow valleys and small islands.

## Changing the data

`diversity.json` and the two map files are finished results. The one-off scripts that made them are not in this repo, so changing the 500 km² rule, the borders or the climate data means writing a new one from the steps on this page.

The classification rules themselves are in `packages/climate/src/koppen.ts`. It classifies one place at a time and agreed with the script on all 2.36 million squares tested. **Changing the rules there does not update the ranking or the maps.**

## Sources

- Beck, H. E., et al. (2023). High-resolution (1 km) Köppen-Geiger maps for 1901–2099 based on constrained CMIP6 projections. *Scientific Data* 10, 724.
- Fick, S. E., and Hijmans, R. J. (2017). WorldClim 2: new 1-km spatial resolution climate surfaces for global land areas. *International Journal of Climatology* 37, 4302–4315.
- Sarricolea, P., Herrera-Ossandon, M., and Meseguer-Ruiz, Ó. (2017). Climatic regionalisation of continental Chile. *Journal of Maps* 13, 66–73.
- Natural Earth, 1:50m Admin 0 countries. Public domain.
