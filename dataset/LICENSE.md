# Licence of the data

The data in this repository have two origins, and different terms apply to them. The MIT License in the main folder covers the code only.

## Results of this study: CC BY 4.0

Copyright (c) 2026 Pei Xu and Hao Zheng.

The results produced in this study are available under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/) ([full text](https://creativecommons.org/licenses/by/4.0/legalcode)). They may be used, changed and passed on, also commercially, if the source is named. This applies to:

- `dataset/results/`
- `build/priority_points_400.csv`
- the estimates and calculated values in `data/attrs.js`, `data/points.js` and `data/charts.js`

Please cite:

> Xu, P., 2026. Municipal Solid Waste building division-data and map [dataset]. Zenodo. https://doi.org/10.5281/zenodo.25745731

## Source data of the Government and other organisations: their own terms

The CC BY 4.0 licence does not cover source data. The Government of the Hong Kong Special Administrative Region and the organisations named in [`README.md`](README.md) own the intellectual property rights in them. This applies to:

- `dataset/inputs/`
- building outlines, heights, names and locations, including `data/geom_*.js` and the matching columns of `dataset/results/buildings.csv`
- names, addresses and other details of recycling points taken from the published list
- names of housing market areas and building groups
- district limits in `data/land.js`

These data were obtained from DATA.GOV.HK, the CSDI Portal and the websites of the departments. Anyone who uses or passes them on must name the sources, acknowledge the owners' rights and follow the [terms of DATA.GOV.HK](https://data.gov.hk/en/terms-and-conditions), the [terms of the CSDI Portal](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC?lang=en) and the terms of each department.

## No warranty

The data are provided as they are. Household waste and the residents of many buildings are model estimates and not measurements. See the section "Limits" in [`README.md`](README.md).
