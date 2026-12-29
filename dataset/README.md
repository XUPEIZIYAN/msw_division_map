# Dataset

Selected input data and building-level results of the paper *Household waste and three-dimensional walking access to recycling points at building level: accessibility and equity in Hong Kong*. All files are CSV in UTF-8 with English column names. An empty cell means that the value is unknown or does not apply.

The input files are cleaned extracts of public data. Columns that the study did not use, Chinese text and contact telephone numbers were left out. The original datasets are listed under Sources.

## Files

| File | Rows | Content |
|---|---|---|
| `inputs/district_domestic_waste_2016_2024.csv` | 162 | Domestic waste of the 18 districts by year |
| `inputs/district_inputs.csv` | 18 | Residents, persons engaged, restaurant licences, commercial floor space and students by district |
| `inputs/waste_composition_2021.csv` | 12 | Composition of domestic waste in Hong Kong |
| `inputs/census_building_groups_2021.csv` | 3,322 | Residents, income and age of census building groups |
| `inputs/recycling_points_sep_2025.csv` | 8,858 | Recycling points with location, users and accepted materials |
| `inputs/resident_points_to_buildings.csv` | 22,852 | Buildings served by each point for residents only |
| `results/buildings.csv` | 148,786 | Residential buildings with residents, estimated waste, walking times and supply of points |
| `results/district_household_waste_2021.csv` | 18 | Household and other parts of domestic waste by district |
| `results/district_access.csv` | 18 | Walking times and coverage by district |
| `results/housing_market_area_access.csv` | 173 | Walking times and coverage by housing market area |
| `results/upgrade_scenarios.csv` | 8 | Effect of adding food waste collection (Table B.11) |
| `results/ranked_points_400.csv` | 400 | First 400 existing points ranked for upgrading |
| `results/sensitivity.csv` | 15 | Sensitivity tests |
| `results/recycling_record_regression.csv` | 32 | Models of the recycling records of estates |

Files are joined by `building_id`, `point_id`, `building_group` and the names of districts and housing market areas.

## Columns

**General.** `lon` and `lat` are WGS 84 coordinates. `t_per_day` is tonnes per day. Columns that begin with `within_10_min_percent` or `beyond_10_min_percent` are shares of residents. `uncovered` is the household waste of residents who live more than 10 minutes from a point. The five groups of materials are paper, plastics and metals; food waste; glass; clothes; and electrical items, which include batteries and lamps.

**`district_domestic_waste_2016_2024.csv`.** `domestic_waste_t_per_day` is the published value. In `domestic_waste_ma_wan_moved_t_per_day` the waste of Ma Wan is moved from Islands to Tsuen Wan, where its residents are counted. The district values for 2021 add up to 6,993 t/day because of rounding; the published total is 6,992.

**`recycling_points_sep_2025.csv`.** `in_regular_use` is 0 for mobile spots that open once or twice a week or less; these are not part of the main results. `position_corrected` is 1 where the published coordinates did not agree with the address. `used_in_study` is 0 for 51 records that were left out. `opening_hours_per_week` is empty where the source gives no hours.

**`census_building_groups_2021.csv`.** The file has 3,286 building groups and 36 records for other properties in an area. Income is the median monthly household income in Hong Kong dollars.

**`buildings.csv`**

| Column | Meaning |
|---|---|
| `building_id`, `building_reference` | Identifiers in the source layer; the second is the reference number of the Lands Department |
| `housing_type` | private, public or village |
| `tenants_purchase_scheme` | 1 for buildings in the 39 estates of the Tenants Purchase Scheme |
| `base_height_mpd`, `height_m` | Height of the base in metres above Principal Datum; height of the building in metres |
| `completion_year` | Known mainly for private buildings |
| `residents_2021` | Residents assigned to the building; the total equals the census count of 7,411,945 |
| `residents_matched_to_group` | 1 where the residents come directly from a census building group (7,314 buildings), 0 where they were estimated from the housing market area |
| `building_group` | Census building group, where one was matched |
| `household_waste_kg_per_day`, `food_waste_kg_per_day` | Estimated household waste and its food waste |
| `lift_assumed` | 1 where the building is treated as having a lift |
| `minutes_inside_building` | Time between the flat and the exit |
| `minutes_to_...` | Time from the flat to the nearest point, including the time inside the building |
| `nearest_is_resident_point_...` | 1 where the nearest point serves only the residents of the estate or building |
| `points_per_t_per_day_...` | Points per tonne of waste per day within 10 minutes |

Times and supply are empty for 3,176 buildings without residents. Times for clothes and electrical items are also empty for 406 buildings on Ma Wan, from which no such point can be reached on the network.

## Limits

- Waste of single buildings is a model estimate. No waste is weighed at this level.
- Residents of buildings with `residents_matched_to_group` = 0 are estimates and are reliable for groups of buildings rather than for one building.
- Times are rounded to 0.01 minutes. Uncovered food waste calculated from `buildings.csv` is 375.1 t/day, against 375.3 in the paper.
- `ranked_points_400.csv` was calculated again for the map. It differs from Table B.11 by no more than 0.2 t/day from 25 to 400 points.

## Not included

| Data | Where to find it |
|---|---|
| Building outlines | Simplified outlines are in `data/geom_*.js` of this repository; original data from the Lands Department |
| Three-dimensional pedestrian network | [CSDI Portal](https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637222018065_52265) |
| Recycling records of single estates | [Environmental Protection Department](https://www.wastereduction.gov.hk/zh-hk/waste-reduction-programme/source-separation-domestic-waste), published with Chinese names only |
| Single restaurant licences | Food and Environmental Hygiene Department; district counts are in `district_inputs.csv` |
| District population of 2024 | Census and Statistics Department |

## Sources

| Data | Provider and dataset |
|---|---|
| Buildings | Lands Department; year of completion from the Buildings Department, [Building Information and Age Records](https://portal.csdi.gov.hk/csdi-webpage/dataset/bd_rcd_1631167534872_19764) |
| Census building groups and housing market areas | Census and Statistics Department, [2021 Population Census](https://portal.csdi.gov.hk/csdi-webpage/dataset/censtatd_rcd_1728978338390_76872); both divisions were developed jointly with Centamap Company Limited |
| Residents by district | Census and Statistics Department, 2016 Population By-census and 2021 Population Census |
| Persons engaged | Census and Statistics Department, Table 215-16008 |
| Students | Education Bureau, Table 925-92026 |
| Domestic waste and its composition | Environmental Protection Department, Monitoring of Solid Waste in Hong Kong, 2016 to 2024 |
| Recycling points | Environmental Protection Department, [Recyclable Collection Points Data](https://data.gov.hk/en-data/dataset/hk-epd-recycteam-waste-less-recyclable-collection-points-data), version of 23 September 2025 |
| Restaurant licences | Food and Environmental Hygiene Department, December 2026 |
| Commercial floor space | Rating and Valuation Department, stock at the end of 2024 |

The Government of the Hong Kong Special Administrative Region and the organisations named above own the intellectual property rights in the source data. The data were obtained from DATA.GOV.HK, the CSDI Portal and the websites of the departments. Anyone who uses or passes on the files in `inputs/` should name these sources and follow the [terms of DATA.GOV.HK](https://data.gov.hk/en/terms-and-conditions), the [terms of the CSDI Portal](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC?lang=en) and the terms of each department. Please cite the paper when using the files in `results/`.
