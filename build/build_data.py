#!/usr/bin/env python3
"""Build the data files of the map from the results of the paper.

Usage:  python3 build_data.py <results_folder> <DCCA_2019.geojson> <manuscript.tex>
Needs:  numpy pandas scipy shapely pyproj

The script only reads its inputs. It writes ../data/*.js and priority_points_400.csv,
and prints a comparison with Tables B.11 and B.12 of the paper.
The source files keep their original Chinese file and column names, which are listed
with English keys in source_lookup.json.
DCCA_2019.geojson (github.com/hkdce/dcca-boundaries) is used for district limits only.
"""
import sys, os, json, base64, sqlite3, unicodedata
import numpy as np, pandas as pd, shapely
from pyproj import Transformer
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
B = sys.argv[1].rstrip('/') + '/'; DC = sys.argv[2]; TEX = open(sys.argv[3], encoding='utf-8').read()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
HERE = os.path.dirname(os.path.abspath(__file__)); LK = json.load(open(os.path.join(HERE, 'source_lookup.json'), encoding='utf-8'))
F = {k: B + v for k, v in LK['files'].items()}; HMA = LK['housing_market_areas']
rd = lambda p, **k: pd.read_csv(p, encoding='utf-8-sig', low_memory=False, **k)
ro = lambda p: sqlite3.connect('file:' + p + '?immutable=1', uri=True)
def js(name, var, obj):
    s = 'window.MSW=window.MSW||{};window.MSW.%s=%s;' % (var, json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
    open(os.path.join(OUT, name), 'w', encoding='utf-8').write(s); print(name, round(len(s.encode()) / 1e6, 2), 'MB')
def latin(s):   # normalise full-width characters and drop anything that is not Latin text
    s = unicodedata.normalize('NFKC', str(s)).replace('\u2019', "'").replace('\u2010', '-').replace('\u2013', '-').replace('\u2014', '-')
    return ' '.join(''.join(c if ord(c) < 0x250 else ' ' for c in s).split())
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

# ---------- Building tables ----------
A = rd(F['access'], dtype={'bg': str, 'Building00': str})
H = rd(F['buildings'], dtype={'bg': str, 'Building00': str, 'BuildingNa': str})
W = rd(F['waste'], dtype={'bg': str, 'Building00': str})
X = rd(F['exits'])
SE = rd(F['groups'], dtype={'bg': str}).drop_duplicates('bg').set_index('bg')
assert (A.OBJECTID == H.OBJECTID).all() and (A.OBJECTID == W.OBJECTID).all() and (A.OBJECTID == X.OBJECTID).all()
n = len(A); pop = A.pop4.fillna(0).values; food = W.food.fillna(0).values; wres = W.w_res.fillna(0).values
bgn = A.bg.map(SE.bg_chi).fillna('')
grp = np.where(A.landuse == 1, 3, np.where(A.landuse == 3, 4, np.where(A.tps == 1, 1, np.where(bgn.str.contains(LK['public_rental']['include']) & ~bgn.str.contains(LK['public_rental']['exclude']), 0, 2)))).astype('u1')
GN = ['Public rental estates', 'TPS estates', 'Other public housing', 'Private housing', 'Village houses']
print('Residents by housing type (million)', {GN[i]: round(pop[grp == i].sum() / 1e6, 2) for i in range(5)})

# ---------- Upgrades: rank existing points and record which one first brings each building within 10 minutes ----------
N = pd.read_sql('select seg_id,u,v,len2,t_ab,t_ba from network', ro(F['network']))
nid, inv = np.unique(np.r_[N.u, N.v], return_inverse=True); nn = len(nid)
N['U'] = inv[:len(N)]; N['V'] = inv[len(N):]; ix = N.set_index('seg_id')
rr = np.r_[N.V, N.U]; kk = np.r_[N.U, N.V]; ww = np.r_[N.t_ab, N.t_ba]; ok = np.isfinite(ww)   # reversed graph
g_ = pd.DataFrame(dict(r=rr[ok], k=kk[ok], w=np.maximum(ww[ok], 1e-6))).groupby(['r', 'k']).w.min().reset_index()
G = csr_matrix((g_.w, (g_.r, g_.k)), shape=(nn, nn))
P = rd(F['point_network']).merge(rd(F['points']), on='id'); PI = P.set_index('id')
S = rd(F['point_buildings']); S['b'] = S.OBJECTID.map({o: i for i, o in enumerate(A.OBJECTID)})
srv = {k: v.b.dropna().astype(int).values for k, v in S.groupby('id')}
ex = []
for e in ('e1', 'e2', 'e3', 'p'):
    s = X[e + '_seg']; m = s.notna(); q = ix.loc[s[m].astype(int)]
    ex.append(dict(b=np.where(m)[0], seg=s[m].astype(int).values, U=q.U.values, V=q.V.values, tab=q.t_ab.values, tba=q.t_ba.values,
                   f=np.clip(X[e + '_pos'][m].values / np.maximum(q.len2.values, 1e-6), 0, 1), sec=X[e + '_sec'][m].values))
E = {k: np.concatenate([x[k] for x in ex]) for k in ex[0]}
def door_time(p, lim=1500):
    s = ix.loc[int(p.seg_id)]; acc = p.dist / 1.22; D = np.full(nn, np.inf)
    for node, t in ((int(s.U), s.t_ab * p.frac), (int(s.V), s.t_ba * (1 - p.frac))):
        if np.isfinite(t): D = np.minimum(D, dijkstra(G, indices=node, limit=lim) + t + acc)
    with np.errstate(invalid='ignore'):
        t = np.fmin(E['tba'] * E['f'] + D[E['U']], E['tab'] * (1 - E['f']) + D[E['V']])
        same = E['seg'] == int(p.seg_id); df = p.frac - E['f'][same]
        t[same] = np.fmin(t[same], np.where(df >= 0, df * E['tab'][same], -df * E['tba'][same]) + acc)
    T = np.full(n, np.inf); np.fmin.at(T, E['b'], np.nan_to_num(t + E['sec'], nan=np.inf)); return T / 60
def gpb(b): return b[8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(b[3] >> 1) & 7]:]
raw = dict(ro(F['outlines']).execute('select OBJECTID,geom from "all"').fetchall())
geo = shapely.from_wkb([gpb(raw[int(o)]) for o in A.OBJECTID])
tf = A.t_food.values
def tex_table(label):   # numeric rows of a table in the manuscript
    s = TEX[TEX.index('\\label{%s}' % label):]; s = s[s.index('\\midrule'):s.index('\\bottomrule')]
    return [[c.strip().replace(',', '') for c in l.split('\\\\')[0].split('&')] for l in s.split('\n') if '&' in l]
# Candidates (Section 3.4): accept paper, plastics or metals but not food waste, and in regular use.
# Points in shops, shopping centres, offices and stations and private recycling shops are left out.
ad = P.address_tc.fillna('').astype(str); en = P.address_en.fillna(''); rt = P.rp_type.astype(int).values; acs = P.access.values; how_ok = [1, 2, 3]
rcp = (ad.str.contains(LK['refuse_point_pattern']) | en.str.contains('RCP|Refuse Collection|Bin Site|bin site|bin-site')).values
KW = LK['commercial_pattern']
MALL = [5264,5281,5314,5325,5349,5519,5897,6086,6195,6421,6423,6943,7111,7112,7276,7296,7438,7439,7440,7441,7442,7474,7477,7478,7479,7480,7482,7484,7486,7487,7488,7489,7490,7491,7492,7499,7501,7502,7504,7505,7506,7511,7512,7513,7514,7524,7534,7535,7536,7537,7538,7539,7541,7542,1079,1095]   # points in shopping centres and offices found by checking addresses (0-based rows of the point table)
mall_id = set(rd(F['points']).id.values[MALL])
shop = (ad.str.contains(KW).values & ~rcp) | P.id.isin(mall_id).values
base = (P.used == 1).values & (P.acc_dry == 1).values & (P.acc_food == 0).values
candP = base & (acs == 1) & (P.open_cls != 5).values & (np.isin(rt, [6, 7]) | (np.isin(rt, [1, 3, 9]) & ~shop))
srv = {k: v.b.dropna().astype(int).values for k, v in S[S.link_how.isin(how_ok)].groupby('id')}
candR = base & (acs == 2) & (P.dup_keep == 1).values & P.id.isin(srv).values
print('Candidates: public', candP.sum(), 'residents only', candR.sum(), '(paper: 2735, 2716)')
unc = (tf > 10) & (pop > 0); fw = np.where(unc, food / 1000, 0); hh = H.height.fillna(0).values / 2
vt = np.where(A.lift == 1, 40 + hh, 2.5 * hh / .398)
sets = {}
for k in np.where(candP | candR)[0]:
    p = P.iloc[k]
    if candR[k]:
        b = srv[p.id]; b = b[unc[b]]
        if not len(b): continue
        T = door_time(p)[b] * 60; d = shapely.distance(geo[b], shapely.Point(p.hk_x, p.hk_y)); v = vt[b]
        T = np.where(d <= 15, np.minimum(T, d / 1.22 + v), T); est = 1.53 * d / 1.22 + v
        g = (T > v + 3 * (est - v) + 60) & (d <= 300); s = b[np.where(g, np.minimum(T, est), T) <= 600]
    else: s = np.where((door_time(p, 600) <= 10) & unc)[0]
    if len(s): sets[k] = s
# Stepwise search: at each step take the point that adds most uncovered food waste
left = fw.copy(); rank = np.zeros(n, 'u2'); gain = {k: left[s].sum() for k, s in sets.items()}; order_ = []
while len(order_) < 400:
    while True:
        k = max(gain, key=gain.get); g = left[sets[k]].sum()
        if g >= gain[k] - 1e-12: break
        gain[k] = g
    s = sets[k]; s = s[(rank[s] == 0)]; rank[s] = len(order_) + 1; order_.append((k, g)); left[s] = 0; del gain[k]
TYPE = {1: 'Recycling bins at public places', 2: 'Points of private estates and buildings', 3: 'Smart bins', 4: 'Mobile Recycling Spots', 5: 'Evening food waste spots',
        6: 'Recycling Stations', 7: 'Recycling Stores', 8: 'Street-corner recycling shops', 9: 'Points of non-government organisations'}
DCN = dict(zip('ABCDEFGHJKLMNPQRST', ['Central and Western', 'Wan Chai', 'Eastern', 'Southern', 'Yau Tsim Mong', 'Sham Shui Po', 'Kowloon City', 'Wong Tai Sin', 'Kwun Tong',
                                      'Tsuen Wan', 'Tuen Mun', 'Yuen Long', 'North', 'Tai Po', 'Sai Kung', 'Sha Tin', 'Kwai Tsing', 'Islands']))
def address(row):
    a, b = latin(row.address_en if isinstance(row.address_en, str) else ''), latin(row.address2_e if isinstance(row.address2_e, str) else '')
    return ', '.join(x.strip(' ,-') for x in (a, b) if x.strip(' ,-') and not (x is b and b in a)) or 'No address in English'
P['addr'] = [address(p) for p in P.itertuples()]
UP = P.iloc[[k for k, _ in order_]]; ulo, ula = Transformer.from_crs(2326, 4326, always_xy=True).transform(UP.hk_x.values, UP.hk_y.values); UP = pd.DataFrame(dict(rank=range(1, 401), id=UP.id.values, address=UP.addr.values, type=UP.rp_type.astype(int).map(TYPE).values,
    users=np.where(UP.access == 1, 'Everyone', 'Residents only'), district=UP.dc_class.map(DCN).values, lon=np.round(ulo, 6), lat=np.round(ula, 6),
    added_t_per_day=np.round([g for _, g in order_], 3), cumulative_t_per_day=np.cumsum([g for _, g in order_]).round(1)))
UP.to_csv(os.path.join(HERE, 'priority_points_400.csv'), index=False)
t100 = [k for k, _ in order_[:100]]; print('First 100 points: refuse collection points', rcp[t100].sum(), 'residents only', (acs[t100] == 2).sum(), '(paper: 17, 19)')

# ---------- Building attributes ----------
lon, lat = H.lon.values, H.lat.values
A['area'] = A.HMA_chi.map(HMA); assert A.area.notna().all()
hma = sorted(A.area.unique()); hi = {h: i for i, h in enumerate(hma)}
dcs = 'ABCDEFGHJKLMNPQRST'; di = {c: i for i, c in enumerate(dcs)}
dcn = DCN; dzh = {v: DCN[k] for k, v in A.groupby('dc_class').dc_chi.first().items()}   # district names in the source tables
nm = H.BuildingNa.fillna('').map(latin)
ge = rd(F['group_names'], dtype=str).drop_duplicates('bg').set_index('bg').bg_eng.map(latin); bgn = A.bg.map(ge).fillna('')
names = [''] + sorted(set(nm) - {''}); ni = {s: i for i, s in enumerate(names)}
bgl = [''] + sorted(set(bgn) - {''}); bi = {s: i for i, s in enumerate(bgl)}
mins = lambda s: np.where(np.isfinite(s), np.clip(np.ceil(s.astype(float) * 10 - 1e-6), 0, 65534), 65535).astype('<u2')
order = np.argsort(A.dc_class.map(di).values, kind='stable')     # by district; the outline files use the same order
inc = A.bg.map(SE.dhi_2)
cols = dict(
    lon=np.round((lon - 113.8) * 1e5).astype('<u2'), lat=np.round((lat - 22.1) * 1e5).astype('<u2'),
    grp=grp, hma=A.area.map(hi).values.astype('u1'), dc=A.dc_class.map(di).values.astype('u1'),
    h=np.round(H.height.fillna(3).clip(lower=2) * 10).values.astype('<u2'), st=H.Storeys.fillna(0).clip(0, 255).values.astype('u1'),
    yr=np.where(pd.to_numeric(H.year, errors='coerce').fillna(0) > 1800, pd.to_numeric(H.year, errors='coerce').fillna(0), 0).astype('<u2'),
    pop=pop.astype('<u2'), w=np.round(wres * 10).clip(0, 65535).astype('<u2'),
    tdry=mins(A.t_dry), tfood=mins(A.t_food), tglass=mins(A.t_glass), tcloth=mins(A.t_cloth), telec=mins(A.t_elec), tv=mins(A.t_vert),
    own=(A.own_dry.fillna(0) * 1 + A.own_food.fillna(0) * 2 + A.own_glass.fillna(0) * 4 + A.own_cloth.fillna(0) * 8 + A.own_elec.fillna(0) * 16 + A.lift.fillna(0) * 32).astype(int).values.astype('u1'),
    rk=rank.astype('<u2'), nm=nm.map(ni).values.astype('<u2'), bg=bgn.map(bi).values.astype('<u2'),
    inc=(inc.fillna(0) / 10).round().clip(0, 65535).values.astype('<u2'),
    **{'a' + k: np.clip(np.nan_to_num(A['a_' + k].astype(float).values), 0, None).astype('<f4') for k in ('dry', 'food', 'glass', 'cloth', 'elec')})
assert len(names) < 65536 and wres.max() * 10 < 65535 and pop.max() < 65535, (len(names), wres.max(), pop.max())
print('Largest values: waste kg/day', wres.max(), 'height m', H.height.max(), 'residents', pop.max())
js('attrs.js', 'attrs', dict(n=n, groups=GN, hma=hma, dc=[dict(c=c, n=dcn[c]) for c in dcs], names=names, bg=bgl,
    cols={k: [v.dtype.str.strip('<|'), b64(v[order])] for k, v in cols.items()}))

# ---------- Outlines by district: WGS84, integer differences of 1e-6 degree, zigzag varint ----------
tr = Transformer.from_crs(2326, 4326, always_xy=True)
print('Coordinate check (degrees)', np.abs(np.array(tr.transform(*shapely.get_coordinates(shapely.centroid(geo[:200])).T)) - [lon[:200], lat[:200]]).max())
gs = shapely.simplify(geo, 0.25, preserve_topology=True)
def varint(vals, buf):
    for v in vals:
        v = (v << 1) ^ (v >> 63)
        while v > 127: buf.append((v & 127) | 128); v >>= 7
        buf.append(v)
nv = 0; dcv = A.dc_class.values
for c in dcs:
    idx = order[dcv[order] == c]; buf = bytearray(); x0, y0 = 114000000, 22300000
    for i in idx:
        polys = [p for p in shapely.get_parts(gs[i]) if not p.is_empty]; varint([len(polys)], buf); px, py = x0, y0
        for p in polys:
            rings = [p.exterior] + list(p.interiors); varint([len(rings)], buf)
            for r_ in rings:
                xy = np.array(r_.coords)[:-1, :2]; lo, la = tr.transform(xy[:, 0], xy[:, 1])
                qx = np.round(np.array(lo) * 1e6).astype(int).tolist(); qy = np.round(np.array(la) * 1e6).astype(int).tolist()
                varint([len(qx)], buf); nv += len(qx); o = []
                for a_, b_ in zip(qx, qy): o += [a_ - px, b_ - py]; px, py = a_, b_
                varint(o, buf)
        x0, y0 = px, py
    s = 'window.MSW=window.MSW||{};(MSW.geom=MSW.geom||{}).%s="%s";' % (c, base64.b64encode(bytes(buf)).decode())
    open(os.path.join(OUT, 'geom_%s.js' % c), 'w').write(s)
print('Vertices', nv, 'outline files MB', round(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.startswith('geom_')) / 1e6, 1))

# ---------- District limits ----------
D = json.load(open(DC)); by = {}
for f in D['features']: by.setdefault(f['properties']['CACODE'][0], []).append(shapely.geometry.shape(f['geometry']).buffer(0))
feats = []
for c, gg in by.items():
    u = shapely.union_all(gg, grid_size=1e-7); u = shapely.simplify(u, 0.00012); u = shapely.set_precision(u, 1e-5)
    feats.append(dict(type='Feature', properties=dict(c=c, n=dcn.get(c, '')), geometry=shapely.geometry.mapping(u)))
js('land.js', 'land', dict(type='FeatureCollection', features=feats))

# ---------- Recycling points ----------
Q = P[(P.used == 1)].copy(); xy = tr.transform(Q.hk_x.values, Q.hk_y.values)
rkp = dict(zip(UP.id.astype(int), UP['rank']))
js('points.js', 'points', dict(types=TYPE, rows=[[round(a, 5), round(b, 5), int(t), int(ac), int(dr) | int(fo) << 1 | int(gl) << 2 | int(cl) << 3 | int(el) << 4, int(dy), int(rkp.get(int(i), 0)), ad]
    for a, b, t, ac, dr, fo, gl, cl, el, dy, i, ad in zip(*xy, Q.rp_type, Q.access, Q.acc_dry, Q.acc_food, Q.acc_glass, Q.acc_cloth, Q.acc_elec, Q.daily, Q.id, Q.addr)]))

# ---------- Chart data ----------
MAT = ['dry', 'food', 'glass', 'cloth', 'elec']; tt = np.arange(0, 30.5, .5); C = {'t': tt.tolist()}
share = lambda t, m: [round(100 * pop[m & (t <= x + 1e-9)].sum() / pop[m].sum(), 2) for x in tt]
lu = A.landuse.values; al = np.ones(n, bool)
C['curve_mat'] = {nm_: {k: share(A['t_' + k].values, m) for k in MAT} for nm_, m in (('all', al), ('private', lu == 1), ('public', lu == 2), ('village', lu == 3))}
C['curve_food_grp'] = [share(tf, grp == i) for i in range(5)]
o = np.argsort(-wres); o = o[pop[o] > 0]; cw = np.cumsum(wres[o]) / wres[o].sum()
sel = np.unique(np.r_[np.round(np.geomspace(1, len(o), 160)).astype(int)]) - 1
C['lorenz'] = [[round(100 * (i + 1) / len(o), 4), round(100 * cw[i], 2), round(float(wres[o[i]]), 1)] for i in sel]
print('Buildings above 500 kg/day', (wres > 500).sum(), 'share of waste', wres[wres > 500].sum() / wres.sum())
g = pd.DataFrame(dict(bg=A.bg, pop=pop, inc=inc)).dropna().query('pop>0').groupby('bg').agg(pop=('pop', 'sum'), inc=('inc', 'first')).sort_values('inc', kind='stable')
g['q'] = (np.ceil(g["pop"].cumsum() / g["pop"].sum() * 5 - 1e-9) - 1).astype(int); qv = A.bg.map(g.q).values
C['income'] = [{k: round(100 * pop[(qv == i) & (A['t_' + k].values <= 10)].sum() / pop[qv == i].sum(), 1) for k in MAT} for i in range(5)]
C['income_rank'] = [round(100 * pop[(qv == i) & ((tf <= 10) | ((rank > 0) & (rank <= 100)))].sum() / pop[qv == i].sum(), 1) for i in range(5)]
print('Lowest and highest income fifth; first 100 points', C['income'][0], C['income'][4], C['income_rank'])
T = lambda p: rd(p).astype(object).where(lambda d: d.notna(), None).values.tolist()
C['district'] = [[r_[0], DCN[r_[0]]] + r_[2:] for r_ in T(F['district_waste']) if r_[0] in DCN]
C['access18'] = [[dzh[r_[0]]] + r_[1:] for r_ in T(F['district_access'])]
WT = dict(food='Food waste', yard='Yard waste', paper_rec='Recyclable paper (cardboard, newspaper, office paper)', paper_oth='Other paper (including laminated packaging)', plas_bot='Plastic bottles',
          plas_oth='Other plastics (bags, tableware and others)', glass='Glass', metal='Metals', textile='Textiles', wood='Wood', hazard='Household hazardous waste', other='Others')
C['comp'] = [[r_[0], WT[r_[0]]] + r_[2:] for r_ in T(F['composition']) if r_[0] in WT]
num = lambda rows: [[x[0]] + [float(v) for v in x[1:]] for x in rows]
C['policy'] = num(tex_table('tab:scenario')); C['cases'] = num(tex_table('tab:cases'))
SN = ['Main result', 'Lift line at 18 m', 'Lift line at 30 m', 'Weight of stairs 1', 'Weight of stairs 4', 'Lift wait 20 s', 'Lift wait 60 s', 'Lift speed 2 m/s', 'Mobile spots included',
      'Estate points linked by name only', 'Public estate bins for own residents only', "Tobler's walking function"]
sens = T(F['sensitivity']); assert len(sens) == len(SN); C['sens'] = [[a] + r_[1:] for a, r_ in zip(SN, sens)]
tab = {x[0]: float(x[2]) for x in tex_table('tab:sens')}; assert all(abs(tab[r_[0]] - float(r_[6])) < .05 for r_ in C['sens']), 'labels do not match Table B.14'
g_ = LK['area_gap_columns']; hg = rd(F['area_gaps']).sort_values(g_['tonnes_beyond'], ascending=False).head(15)
C['hma15'] = [[HMA[a], dzh[b], c, d, round(float(food[(A.HMA_chi == a).values & (tf > 10) & (pop > 0)].sum()) / 1000, 3)] for a, b, c, d, e in hg[[g_[k] for k in ('area', 'district', 'residents', 'share_beyond', 'tonnes_beyond')]].values.tolist()]
C['regcover'] = T(F['record_cover']); C['upcum'] = [0] + UP.cumulative_t_per_day.tolist()
C['up'] = UP[['rank', 'address', 'type', 'users', 'district', 'lon', 'lat', 'added_t_per_day']].values.tolist()
js('charts.js', 'charts', C)

# ---------- Comparison with the paper ----------
pct = lambda m, x: round(100 * pop[x & m].sum() / pop[m].sum(), 1)
def sc(k, tps=False): c_ = (tf <= 10) | ((rank > 0) & (rank <= k)) | (tps & (grp == 1)); return round(food[~c_ & (pop > 0)].sum() / 1000, 1), pct(al, c_), [pct(grp == i, c_) for i in range(5)]
for k in (0, 25, 50, 100, 200, 400): print('Upgraded points', k, sc(k), 'paper', [x for x in C['policy'] if x[0].startswith('Present' if k == 0 else '%d ' % k)])
print('One bin in each TPS block', sc(0, True), 'and 100 points', sc(100, True))
print('Within 10 min (%)', {k: pct(al, A['t_' + k].values <= 10) for k in MAT}, 'food waste within 5 min', pct(al, tf <= 5), 'household waste t/day', wres.sum() / 1000)
for z in ('Shek Kip Mei', 'Sham Shui Po', 'Ma On Shan', 'Mid-Levels Central', 'City One Shatin', 'Kam Tin'):
    m = (A.area == z).values & (pop > 0); print(z, m.sum(), pop[m].sum(), *[(pct(m, c_), round(food[m & ~c_].sum() / 1000, 1)) for c_ in (tf <= 10, (tf <= 10) | ((rank > 0) & (rank <= 100)))])
print(*C['cases'], sep='\n')
