# Household waste and walking access to recycling points in Hong Kong: interactive map

This repository accompanies the paper *Household waste and three-dimensional walking access to recycling points at building level: accessibility and equity in Hong Kong*. It shows the building-level results on a map and the main figures as interactive charts.

## Opening the map

Open `index.html` in a current desktop browser. Nothing needs to be installed and no server is required. The basemap is loaded from the Lands Department and needs an internet connection. All results are stored in the repository.

## What it shows

**Map.** The map holds 148,786 residential buildings with their outlines and heights, in 2D, 2.5D and 3D. Buildings can be coloured by walking time to the nearest point for five groups of materials, by the supply of points per tonne of waste, by household waste, by housing type, or by the change after existing points are upgraded to take food waste. Results can be read for all of Hong Kong, a district, a housing market area or a single building. The six neighbourhoods of Section 4.5 can be opened directly.

**Charts.** Eighteen charts follow the order of the results in the paper. Each one names the figure or table it corresponds to.

## Files

| Path | Content |
|---|---|
| `index.html`, `css/`, `js/` | The page |
| `data/attrs.js` | Attributes of each building, stored by column |
| `data/geom_*.js` | Building outlines, one file per district |
| `data/points.js` | 8,807 recycling points |
| `data/charts.js` | Values behind the charts |
| `data/land.js` | District limits |
| `dataset/` | Selected input data and building-level results as CSV files, described in [`dataset/README.md`](dataset/README.md) |
| `build/build_data.py` | Script that writes the files in `data/` |
| `build/export_dataset.py` | Script that writes the files in `dataset/` |
| `build/source_lookup.json` | Original names of source files, columns and places, with English keys |
| `build/priority_points_400.csv` | The first 400 existing points ranked for upgrading |
| `vendor/` | MapLibre GL JS 5.24.2 with its licence |

## Data for reuse

The folder `dataset/` holds the data in a form that can be opened in a spreadsheet, statistical software or GIS: district waste and activity data, census building groups, recycling points, and the results for 148,786 buildings, 173 housing market areas and 18 districts. The page itself does not read these files.

## Rebuilding the data

    pip install numpy pandas scipy shapely pyproj
    python3 build/build_data.py <results_folder> <DCCA_2019.geojson> <manuscript.tex>
    python3 build/export_dataset.py <results_folder> <manuscript.tex>

`<results_folder>` holds the full working files of the study. Only the selection in `dataset/` is part of this repository. The scripts read the working files without changing them. At the end `build_data.py` prints its results next to Table B.11, followed by the six neighbourhoods and the rows of Table B.12.

The source files carry Chinese names because the original government data do. These names are kept in `source_lookup.json` as Unicode escapes and must match the files exactly.

After any change to `css/`, `js/` or `data/`, raise the version number after `?v=` in `index.html`. Browsers otherwise keep showing old copies.

Tables B.11 and B.12 are read from the manuscript. Values from Tables 1, B.9, B.10, B.13 and B.14 and the notes on the six neighbourhoods are typed into `js/charts.js` and need to be updated by hand if the paper changes.

## Notes on the values

- Residents and waste refer to 2021, recycling points to September 2025.
- Household waste of single buildings is an estimate. No waste is weighed at this level.
- The ranking of points was computed again for the map with the rules of Section 3.4. From 25 to 400 points, uncovered food waste differs from Table B.11 by no more than 0.2 t/day. The script keeps 2,723 candidate points for estate residents, against 2,716 in the paper; the 7 additional points do not change these results.
- Public rental estates are identified by the names of census building groups. The map assigns 1.97 million residents to them, against 1.96 million in the paper, so shares for this group can differ by about one percentage point. The charts page shows the values of the paper in its tables.
- Times are stored in steps of 0.1 minutes, rounded up. Medians on the map can be 0.1 minutes above those in the paper.
- Buildings are drawn from a common level, without terrain or podiums.

## Sources

- Building outlines, three-dimensional pedestrian network, basemap: Lands Department, Hong Kong SAR Government
- Population, income and building groups: 2021 Population Census, Census and Statistics Department
- District waste statistics and recycling points: Environmental Protection Department
- Year of completion of private buildings: Buildings Department
- District limits: merged from the 2019 District Council constituency areas of the Electoral Affairs Commission, converted by github.com/hkdce/dcca-boundaries

## Licence

The code is available under the [MIT License](LICENSE). The results of this study are available under CC BY 4.0. The source data remain the property of the Government of the Hong Kong SAR and the other organisations named under "Sources" and follow their own terms. Details are in [`dataset/LICENSE.md`](dataset/LICENSE.md). MapLibre GL JS in `vendor/` keeps its own licence.

Map lines delineate study areas and do not necessarily depict accepted national boundaries.
