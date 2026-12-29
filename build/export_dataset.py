#!/usr/bin/env python3
"""Export the input tables and the building-level results of the paper as English CSV files.

Usage:  python3 export_dataset.py <results_folder> <manuscript.tex>
Needs:  numpy pandas pyproj, and priority_points_400.csv written by build_data.py

The script only reads its inputs and writes ../dataset/. Chinese file, column and place
names of the source files are listed with English keys in source_lookup.json.
"""
import sys, os, json, unicodedata
import numpy as np, pandas as pd
from pyproj import Transformer

B = sys.argv[1].rstrip('/') + '/'; TEX = open(sys.argv[2], encoding='utf-8').read()
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'dataset')
LK = json.load(open(os.path.join(HERE, 'source_lookup.json'), encoding='utf-8'))
F = {k: B + v for k, v in LK['files'].items()}; HMA = LK['housing_market_areas']
for d in ('inputs', 'results'): os.makedirs(os.path.join(OUT, d), exist_ok=True)
rd = lambda p, **k: pd.read_csv(p, encoding='utf-8-sig', low_memory=False, **k)
DCN = dict(zip('ABCDEFGHJKLMNPQRST', ['Central and Western', 'Wan Chai', 'Eastern', 'Southern', 'Yau Tsim Mong', 'Sham Shui Po', 'Kowloon City', 'Wong Tai Sin', 'Kwun Tong',
                                      'Tsuen Wan', 'Tuen Mun', 'Yuen Long', 'North', 'Tai Po', 'Sai Kung', 'Sha Tin', 'Kwai Tsing', 'Islands']))
MAT = dict(dry='paper_plastics_metals', food='food_waste', glass='glass', cloth='clothes', elec='electrical_items')

def latin(s):
    s = unicodedata.normalize('NFKC', '' if s is None or s != s else str(s)).replace('\u2019', "'").replace('\u2010', '-').replace('\u2013', '-').replace('\u2014', '-')
    return ' '.join(''.join(c if ord(c) < 0x250 else ' ' for c in s).split())

def save(name, d):
    p = os.path.join(OUT, name); d.to_csv(p, index=False, encoding='utf-8')
    assert not any(ord(c) > 0x2e7f for c in open(p, encoding='utf-8').read()), name
    print('%-45s %7d rows %6.2f MB' % (name, len(d), os.path.getsize(p) / 1e6))

def whole(s): return pd.to_numeric(s, errors='coerce').round().astype('Int64')

# ---------- Inputs by district ----------
w = rd(F['district_waste_by_year']).query('2016 <= year <= 2024'); isl = rd(F['islands_waste_by_year'])
mw = isl[isl.isl == LK['ma_wan']].set_index('year').t
w = pd.DataFrame(dict(year=w.year, district_code=w.dc, district=w.dc.map(DCN), domestic_waste_t_per_day=w.dom))
move = np.where(w.district_code == 'K', 1, np.where(w.district_code == 'T', -1, 0)) * w.year.map(mw).values
w['domestic_waste_ma_wan_moved_t_per_day'] = w.domestic_waste_t_per_day + move
save('inputs/district_domestic_waste_2016_2024.csv', w.sort_values(['year', 'district_code']))

d = pd.DataFrame(dict(district_code=list(DCN), district=list(DCN.values()))).set_index('district_code')
for y in (2016, 2021):
    c = rd(F['census_%d' % y]).set_index('dc_class')
    for k, v in (('all', 't_pop'), ('public_housing', 'pop_pub'), ('private_housing', 'pop_pri')): d['residents_%s_%d' % (k, y)] = whole(c[v])
e = rd(F['employment']).query('year == 2021')
for k, v in LK['industries'].items(): d['persons_engaged_%s_2021' % k] = whole(e[e.ind == v].set_index('dc').n)
r = rd(F['restaurants']); names = {**{v: k for k, v in DCN.items()}, 'Yau Tsim': 'E', 'Mong Kok': 'E', 'Central/Western': 'A'}
d['restaurant_licences_dec_2026'] = whole(r.SEARCH01_EN.map(names).value_counts()); assert d.restaurant_licences_dec_2026.sum() == len(r)
f = rd(F['floor_space'], header=1); d['private_commercial_floor_space_m2_end_2024'] = whole(f.set_index(f.District.map({v: k for k, v in DCN.items()})).iloc[:, 1].loc[list(DCN)])
s = rd(F['students'], header=None, dtype=str); T = LK['student_table']; hd = s.iloc[4:6]
cols = [i for i in range(3, s.shape[1]) if hd.iloc[1, i] == T['all_grades']]; assert len(cols) == 3
s = s[(s[0] == '2021-2022') & (s[2] == T['both_sexes'])].set_index(1)
for k, i in zip(('kindergarten', 'primary', 'secondary'), cols): d['students_%s_2021_22' % k] = whole(s[i].str.replace(',', '').reindex([T['districts'][c] for c in d.index]).set_axis(d.index))
assert d.notna().all().all(); save('inputs/district_inputs.csv', d.reset_index())

LB = dict(food='Food waste', yard='Yard waste', paper_rec='Recyclable paper (cardboard, newspaper, office paper)', paper_oth='Other paper, including laminated packaging', plas_bot='Plastic bottles',
          plas_oth='Other plastics (bags, tableware and others)', glass='Glass', metal='Metals', textile='Textiles', wood='Wood', hazard='Household hazardous waste', other='Others')
c = rd(F['composition']); c.columns = ['key', 'x', 'domestic', 'share', 'household']; c = c[c.key.isin(LB)]
save('inputs/waste_composition_2021.csv', pd.DataFrame(dict(waste_type=c.key.map(LB), domestic_waste_t_per_day=c.domestic, share_percent=c.share, household_waste_t_per_day=c.household)).sort_values('share_percent', ascending=False))

# ---------- Census building groups ----------
g = rd(F['groups'], dtype={'bg': str}); ge = rd(F['group_names'], dtype=str).drop_duplicates('bg').set_index('bg').bg_eng.map(latin)
save('inputs/census_building_groups_2021.csv', pd.DataFrame(dict(building_group=g.bg, name=g.bg.map(ge), housing_market_area=g.hma_chi.map(HMA), residents=whole(g.t_pop),
     median_household_income_hkd=whole(g.dhi_2), share_aged_65_and_over_percent=g.age_4)))

# ---------- Recycling points ----------
P = rd(F['point_network']).merge(rd(F['points']), on='id'); lo, la = Transformer.from_crs(2326, 4326, always_xy=True).transform(P.hk_x.values, P.hk_y.values)
TYPE = {1: 'Recycling bins at public places', 2: 'Points of private estates and buildings', 3: 'Smart bins', 4: 'Mobile Recycling Spots', 5: 'Evening food waste spots',
        6: 'Recycling Stations', 7: 'Recycling Stores', 8: 'Street-corner recycling shops', 9: 'Points of non-government organisations'}
a, b = P.address_en.map(latin), P.address2_e.map(latin)
q = pd.DataFrame(dict(point_id=P.id, type=P.rp_type.astype(int).map(TYPE), address=[', '.join(x for x in (i.strip(' ,-'), '' if j in i else j.strip(' ,-')) if x) for i, j in zip(a, b)],
    district=P.dc_class.map(DCN), lon=np.round(lo, 6), lat=np.round(la, 6), users=P.access.map({1: 'everyone', 2: 'residents only', 3: 'staff, students or customers'}),
    **{'accepts_' + v: P['acc_' + k] for k, v in MAT.items()}, in_regular_use=P.daily, opening_hours_per_week=P.open_hrs, position_corrected=P.moved, used_in_study=P.used))
save('inputs/recycling_points_sep_2025.csv', q)
s = rd(F['point_buildings']); s = s[s.link_how.isin([1, 2, 3])]
save('inputs/resident_points_to_buildings.csv', pd.DataFrame(dict(point_id=s.id, building_id=s.OBJECTID)).drop_duplicates())

# ---------- Buildings ----------
A = rd(F['access'], dtype={'bg': str}); H = rd(F['buildings'], dtype={'bg': str}); W = rd(F['waste'], dtype={'bg': str})
assert (A.OBJECTID == H.OBJECTID).all() and (A.OBJECTID == W.OBJECTID).all()
yr = pd.to_numeric(H.year, errors='coerce'); lived = A.pop4 > 0
x = pd.DataFrame(dict(building_id=H.OBJECTID, building_reference=H.GeoRefNo, name=H.BuildingNa.map(latin), district=H.dc_class.map(DCN), housing_market_area=H.HMA_chi.map(HMA), building_group=H.bg,
    lon=H.lon, lat=H.lat, housing_type=H.landuse.map({1: 'private', 2: 'public', 3: 'village'}), tenants_purchase_scheme=A.tps.fillna(0).astype(int), footprint_m2=H.Shape_Area.round(1),
    base_height_mpd=H.BaseHeight.round(1), height_m=H.height.round(1), storeys=whole(H.Storeys), completion_year=whole(yr.where(yr > 1800)), residents_2021=H.pop4, residents_matched_to_group=(H.DataSource == 1).astype(int),
    household_waste_kg_per_day=W.w_res, food_waste_kg_per_day=W.food, lift_assumed=A.lift, minutes_inside_building=A.t_vert,
    **{'minutes_to_' + v: A['t_' + k] for k, v in MAT.items()}, **{'nearest_is_resident_point_' + v: whole(A['own_' + k].where(lived)) for k, v in MAT.items()},
    **{'points_per_t_per_day_' + v: A['a_' + k].astype(float).round(4) for k, v in MAT.items()}))
save('results/buildings.csv', x)

# ---------- Results by area, scenarios and tests ----------
D = rd(F['district_waste']); D = D[D.iloc[:, 0].isin(DCN)]
save('results/district_household_waste_2021.csv', pd.DataFrame(np.c_[D.iloc[:, 0].map(DCN), D.iloc[:, 2:9], D.iloc[:, 13:15]], columns=['district', 'domestic_waste_t_per_day', 'household_t_per_day',
     'shops_restaurants_schools_t_per_day', 'rural_excess_t_per_day', 'non_household_share_percent', 'non_household_share_low_90', 'non_household_share_high_90', 'household_kg_per_person_per_day', 'leave_one_out_error_percent']))
dz = {v: DCN[k] for k, v in H.groupby('dc_class').dc_chi.first().items()}
D = rd(F['district_access']); order = ['dry', 'food', 'glass', 'cloth', 'elec']
save('results/district_access.csv', pd.DataFrame(np.c_[D.iloc[:, 0].map(dz), D.iloc[:, 1:12]], columns=['district'] + ['median_minutes_' + MAT[m] for m in order] + ['within_10_min_percent_' + MAT[m] for m in order] + ['uncovered_food_waste_t_per_day']))
D = rd(F['area_gaps']); K = LK['area_columns']
save('results/housing_market_area_access.csv', pd.DataFrame(dict(housing_market_area=D[K['area']].map(HMA), district=D[K['district']].map(dz), residents=D[K['residents']],
     **{n + '_' + MAT[m]: D[K[k].format(m=m)] for k, n in (('median', 'median_minutes'), ('share_beyond', 'beyond_10_min_percent'), ('tonnes_beyond', 'uncovered_t_per_day')) for m in order})))
def tex_table(label, columns):
    t = TEX[TEX.index('\\label{%s}' % label):]; t = t[t.index('\\midrule'):t.index('\\bottomrule')]
    return pd.DataFrame([[c.strip().replace(',', '') for c in l.split('\\\\')[0].split('&')] for l in t.split('\n') if '&' in l], columns=columns)
save('results/upgrade_scenarios.csv', tex_table('tab:scenario', ['scenario', 'uncovered_food_waste_t_per_day', 'within_5_min_percent_all', 'within_10_min_percent_all', 'within_10_min_percent_tps', 'within_10_min_percent_other_public', 'within_10_min_percent_private', 'within_10_min_percent_village']))
save('results/sensitivity.csv', tex_table('tab:sens', ['test', 'within_5_min_percent_food_waste'] + ['within_10_min_percent_' + MAT[m] for m in ('food', 'dry', 'elec', 'glass', 'cloth')]))
up = pd.read_csv(os.path.join(HERE, 'priority_points_400.csv')).rename(columns={'id': 'point_id'}); save('results/ranked_points_400.csv', up)
g = rd(F['regression']); V = dict(t_dry='One more minute to a point', l_inc='Log of median household income', old10='10 percentage points more residents aged 65 and over', PRH='Public rental housing', SSF='Subsidised sale housing',
    TPS='TPS estates', l_pop='Log of residents', t_vert='One more minute inside the building', t_out='One more minute outside'); assert g['var'].isin(V).all()
save('results/recycling_record_regression.csv', pd.DataFrame(dict(model=g.spec, variable=g['var'].map(V), ratio=g.ratio, low_95=g.lo, high_95=g.hi, p_value=g.p, estates=g.n, estates_with_published_amount=g.n_kg, management_companies=g.mgr)))

# ---------- Checks against the paper ----------
z = x[x.residents_2021 > 0]; near = z.minutes_to_food_waste <= 10
print('Buildings', len(x), 'inhabited', len(z), 'residents', z.residents_2021.sum(), 'household waste t/day', round(x.household_waste_kg_per_day.sum() / 1000, 1))
print('Within 10 min of food waste (%)', round(100 * z.residents_2021[near].sum() / z.residents_2021.sum(), 1), 'uncovered t/day', round(z.food_waste_kg_per_day[~near].sum() / 1000, 1))
print('Domestic waste 2021 t/day', w[w.year == 2021].domestic_waste_t_per_day.sum(), 'Tsuen Wan', w[(w.year == 2021) & (w.district_code == 'K')].iloc[0, 3:].tolist())
print('Points', len(q), 'used', q.used_in_study.sum(), 'groups residents', rd(F['groups']).t_pop.sum()); print(d.drop(columns='district').sum().to_string())
