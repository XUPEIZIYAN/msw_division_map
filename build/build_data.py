#!/usr/bin/env python3
"""把「人口数据处理」里的研究结果转成网页用的数据文件。只读输入，只写 ../data/。
用法: python3 build_data.py <人口数据处理文件夹> <DCCA_2019.geojson> <manuscript.tex>
依赖: numpy pandas scipy shapely pyproj
DCCA_2019.geojson 来自 github.com/hkdce/dcca-boundaries（选举管理委员会 2019 年选区边界），只用来画陆地和区界。"""
import sys, os, json, base64, sqlite3
import numpy as np, pandas as pd, shapely
from pyproj import Transformer
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
B = sys.argv[1].rstrip('/') + '/'; DC = sys.argv[2]; TEX = open(sys.argv[3], encoding='utf-8').read()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
R = B + '回收可达性分析/'
rd = lambda p, **k: pd.read_csv(p, encoding='utf-8-sig', low_memory=False, **k)
ro = lambda p: sqlite3.connect('file:' + p + '?immutable=1', uri=True)
def js(name, var, obj):
    s = 'window.MSW=window.MSW||{};window.MSW.%s=%s;' % (var, json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
    open(os.path.join(OUT, name), 'w', encoding='utf-8').write(s); print(name, round(len(s.encode()) / 1e6, 2), 'MB')
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

# ---------- 楼栋表 ----------
A = rd(R + '楼栋回收可达性.csv', dtype={'bg': str, 'Building00': str})
H = rd(B + '住宅all.csv', dtype={'bg': str, 'Building00': str, 'BuildingNa': str})
W = rd(B + '非住户与分类型垃圾/住宅all_分类型垃圾.csv', dtype={'bg': str, 'Building00': str})
X = rd(B + '路网处理/楼栋路网对应表.csv')
SE = rd(R + '组群社会经济.csv', dtype={'bg': str}).drop_duplicates('bg').set_index('bg')
assert (A.OBJECTID == H.OBJECTID).all() and (A.OBJECTID == W.OBJECTID).all() and (A.OBJECTID == X.OBJECTID).all()
n = len(A); pop = A.pop4.fillna(0).values; food = W.food.fillna(0).values; wres = W.w_res.fillna(0).values
bgn = A.bg.map(SE.bg_chi).fillna('')
grp = np.where(A.landuse == 1, 3, np.where(A.landuse == 3, 4, np.where(A.tps == 1, 1, np.where(bgn.str.contains('邨') & ~bgn.str.contains('新邨|健康邨|龍田邨'), 0, 2)))).astype('u1')
GN = ['公共租住屋邨', '租置屋邨', '其他公营房屋', '私人房屋', '村屋']
print('各类人口(百万)', {GN[i]: round(pop[grp == i].sum() / 1e6, 2) for i in range(5)})

# ---------- 加点方案：重算每栋楼由名单上的第几个点带进 10 分钟 ----------
N = pd.read_sql('select seg_id,u,v,len2,t_ab,t_ba from network', ro(B + '路网处理/三维路网_修补.gpkg'))
nid, inv = np.unique(np.r_[N.u, N.v], return_inverse=True); nn = len(nid)
N['U'] = inv[:len(N)]; N['V'] = inv[len(N):]; ix = N.set_index('seg_id')
rr = np.r_[N.V, N.U]; kk = np.r_[N.U, N.V]; ww = np.r_[N.t_ab, N.t_ba]; ok = np.isfinite(ww)   # 反向图
g_ = pd.DataFrame(dict(r=rr[ok], k=kk[ok], w=np.maximum(ww[ok], 1e-6))).groupby(['r', 'k']).w.min().reset_index()
G = csr_matrix((g_.w, (g_.r, g_.k)), shape=(nn, nn))
P = rd(R + '回收点路网对应表.csv').merge(rd(B + '回收点_标记.csv'), on='id'); PI = P.set_index('id')
S = rd(B + '回收点标记/限制点服务楼栋.csv'); S['b'] = S.OBJECTID.map({o: i for i, o in enumerate(A.OBJECTID)})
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
raw = dict(ro(B + '楼栋面.gpkg').execute('select OBJECTID,geom from "all"').fetchall())
geo = shapely.from_wkb([gpb(raw[int(o)]) for o in A.OBJECTID])
tf = A.t_food.values
def tex_table(label):   # 读论文表格的数字行
    s = TEX[TEX.index('\\label{%s}' % label):]; s = s[s.index('\\midrule'):s.index('\\bottomrule')]
    return [[c.strip().replace(',', '') for c in l.split('\\\\')[0].split('&')] for l in s.split('\n') if '&' in l]
# 候选点：收纸塑金、不收厨余、每天开放；不含店铺、商场、写字楼、车站和私人回收店（论文 3.4 节，2026-12-29 更正后的规则）
ad = P.address_tc.fillna('').astype(str); en = P.address_en.fillna(''); rt = P.rp_type.astype(int).values; acs = P.access.values; how_ok = [1, 2, 3]
rcp = (ad.str.contains('垃圾站|垃圾收集站|垃圾收集點|垃圾收集点|桶站|RCP') | en.str.contains('RCP|Refuse Collection|Bin Site|bin site|bin-site')).values
KW = '舖|鋪|麥當勞|7-ELEVEN|屈臣氏|豐澤|萬寧|百佳|惠康|便利店|超級市場|超市|商場|購物|銀行|餐廳|酒店|港鐵公司|百貨|專門店|分店|商業大廈|膠樽回收|國際廣場|免「廢」'
MALL = [5264,5281,5314,5325,5349,5519,5897,6086,6195,6421,6423,6943,7111,7112,7276,7296,7438,7439,7440,7441,7442,7474,7477,7478,7479,7480,7482,7484,7486,7487,7488,7489,7490,7491,7492,7499,7501,7502,7504,7505,7506,7511,7512,7513,7514,7524,7534,7535,7536,7537,7538,7539,7541,7542,1079,1095]   # 逐条核对地址后排除的商场、写字楼点（回收点_标记.csv 的行号，从 0 起）
mall_id = set(rd(B + '回收点_标记.csv').id.values[MALL])
shop = (ad.str.contains(KW).values & ~rcp) | P.id.isin(mall_id).values
base = (P.used == 1).values & (P.acc_dry == 1).values & (P.acc_food == 0).values
candP = base & (acs == 1) & (P.open_cls != 5).values & (np.isin(rt, [6, 7]) | (np.isin(rt, [1, 3, 9]) & ~shop))
srv = {k: v.b.dropna().astype(int).values for k, v in S[S.link_how.isin(how_ok)].groupby('id')}
candR = base & (acs == 2) & (P.dup_keep == 1).values & P.id.isin(srv).values
print('候选 公众', candP.sum(), '只限住户', candR.sum(), '（论文 2735、2716）')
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
# 逐步选点：每次选新增覆盖厨余最多的点
left = fw.copy(); rank = np.zeros(n, 'u2'); gain = {k: left[s].sum() for k, s in sets.items()}; order_ = []
while len(order_) < 400:
    while True:
        k = max(gain, key=gain.get); g = left[sets[k]].sum()
        if g >= gain[k] - 1e-12: break
        gain[k] = g
    s = sets[k]; s = s[(rank[s] == 0)]; rank[s] = len(order_) + 1; order_.append((k, g)); left[s] = 0; del gain[k]
UP = P.iloc[[k for k, _ in order_]][['id', 'address_tc', 'rp_type_c', 'access', 'dc_class', 'lgt', 'lat']].copy(); UP.columns = ['id', '地址', '类型', '开放对象', '区', '经度', '纬度']
UP['开放对象'] = UP['开放对象'].map({1: '公众', 2: '只限住户'}); UP.insert(0, '次序', range(1, 401)); UP['新增覆盖厨余_吨每日'] = np.round([g for _, g in order_], 3); UP['累计_吨每日'] = np.cumsum([g for _, g in order_]).round(1)
UP.to_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)), '优先加收厨余的400个现有点_更正.csv'), index=False, encoding='utf-8-sig')
t100 = [k for k, _ in order_[:100]]; print('前100点 垃圾收集站', rcp[t100].sum(), '只限住户', (acs[t100] == 2).sum(), '（论文 17、19）'); print(UP.head(6)[['id', '地址']].values.tolist())

# ---------- 写楼栋属性 ----------
lon, lat = H.lon.values, H.lat.values
hma = sorted(A.HMA_chi.fillna('').unique()); hi = {h: i for i, h in enumerate(hma)}
dcs = 'ABCDEFGHJKLMNPQRST'; di = {c: i for i, c in enumerate(dcs)}
dcn = A.groupby('dc_class').dc_chi.first()
print({c: dcn[c] for c in dcs}, set(A.dc_class) - set(dcs))
nm = A.Building00.fillna(''); nm = nm.where(nm != '', H.BuildingNa.fillna(''))
names = [''] + sorted(set(nm) - {''}); ni = {s: i for i, s in enumerate(names)}
bgl = [''] + sorted(set(bgn) - {''}); bi = {s: i for i, s in enumerate(bgl)}
mins = lambda s: np.where(np.isfinite(s), np.clip(np.ceil(s.astype(float) * 10 - 1e-6), 0, 65534), 65535).astype('<u2')
order = np.argsort(A.dc_class.map(di).values, kind='stable')     # 按区排序，几何文件用同一次序
inc = A.bg.map(SE.dhi_2)
cols = dict(
    lon=np.round((lon - 113.8) * 1e5).astype('<u2'), lat=np.round((lat - 22.1) * 1e5).astype('<u2'),
    grp=grp, hma=A.HMA_chi.fillna('').map(hi).values.astype('u1'), dc=A.dc_class.map(di).values.astype('u1'),
    h=np.round(H.height.fillna(3).clip(lower=2) * 10).values.astype('<u2'), st=H.Storeys.fillna(0).clip(0, 255).values.astype('u1'),
    yr=np.where(pd.to_numeric(H.year, errors='coerce').fillna(0) > 1800, pd.to_numeric(H.year, errors='coerce').fillna(0), 0).astype('<u2'),
    pop=pop.astype('<u2'), w=np.round(wres * 10).clip(0, 65535).astype('<u2'),
    tdry=mins(A.t_dry), tfood=mins(A.t_food), tglass=mins(A.t_glass), tcloth=mins(A.t_cloth), telec=mins(A.t_elec), tv=mins(A.t_vert),
    own=(A.own_dry.fillna(0) * 1 + A.own_food.fillna(0) * 2 + A.own_glass.fillna(0) * 4 + A.own_cloth.fillna(0) * 8 + A.own_elec.fillna(0) * 16 + A.lift.fillna(0) * 32).astype(int).values.astype('u1'),
    rk=rank.astype('<u2'), nm=nm.map(ni).values.astype('<u2'), bg=bgn.map(bi).values.astype('<u2'),
    inc=(inc.fillna(0) / 10).round().clip(0, 65535).values.astype('<u2'),
    **{'a' + k: np.clip(np.nan_to_num(A['a_' + k].astype(float).values), 0, None).astype('<f4') for k in ('dry', 'food', 'glass', 'cloth', 'elec')})
assert len(names) < 65536 and wres.max() * 10 < 65535 and pop.max() < 65535, (len(names), wres.max(), pop.max())
print('最大垃圾量 kg/日', wres.max(), '最高楼', H.height.max(), '最多人', pop.max())
js('attrs.js', 'attrs', dict(n=n, groups=GN, hma=hma, dc=[dict(c=c, n=dcn[c]) for c in dcs], names=names, bg=bgl,
    cols={k: [v.dtype.str.strip('<|'), b64(v[order])] for k, v in cols.items()}))

# ---------- 每区楼栋轮廓：WGS84，1e-6 度整数差分，zigzag varint ----------
tr = Transformer.from_crs(2326, 4326, always_xy=True)
print('坐标核对(度)', np.abs(np.array(tr.transform(*shapely.get_coordinates(shapely.centroid(geo[:200])).T)) - [lon[:200], lat[:200]]).max())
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
print('顶点', nv, '几何合计 MB', round(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.startswith('geom_')) / 1e6, 1))

# ---------- 陆地与区界 ----------
D = json.load(open(DC)); by = {}
for f in D['features']: by.setdefault(f['properties']['CACODE'][0], []).append(shapely.geometry.shape(f['geometry']).buffer(0))
feats = []
for c, gg in by.items():
    u = shapely.union_all(gg, grid_size=1e-7); u = shapely.simplify(u, 0.00012); u = shapely.set_precision(u, 1e-5)
    feats.append(dict(type='Feature', properties=dict(c=c, n=dcn.get(c, '')), geometry=shapely.geometry.mapping(u)))
js('land.js', 'land', dict(type='FeatureCollection', features=feats))

# ---------- 回收点 ----------
Q = P[(P.used == 1)].copy(); xy = tr.transform(Q.hk_x.values, Q.hk_y.values)
tnames = {int(k): v for k, v in Q.drop_duplicates('rp_type').set_index('rp_type').rp_type_c.items()}
rkp = {int(q.id): i + 1 for i, q in UP.iterrows()}
addr = (Q.address_tc.fillna('') + ' ' + Q.address2_t.fillna('')).str.strip().where(lambda s: s != '', Q.address_en.fillna(''))
js('points.js', 'points', dict(types=tnames, rows=[[round(a, 5), round(b, 5), int(t), int(ac), int(dr) | int(fo) << 1 | int(gl) << 2 | int(cl) << 3 | int(el) << 4, int(dy), rkp.get(int(i), 0), ad]
    for a, b, t, ac, dr, fo, gl, cl, el, dy, i, ad in zip(*xy, Q.rp_type, Q.access, Q.acc_dry, Q.acc_food, Q.acc_glass, Q.acc_cloth, Q.acc_elec, Q.daily, Q.id, addr)]))

# ---------- 图表数据 ----------
MAT = ['dry', 'food', 'glass', 'cloth', 'elec']; tt = np.arange(0, 30.5, .5); C = {'t': tt.tolist()}
share = lambda t, m: [round(100 * pop[m & (t <= x + 1e-9)].sum() / pop[m].sum(), 2) for x in tt]
lu = A.landuse.values; al = np.ones(n, bool)
C['curve_mat'] = {nm_: {k: share(A['t_' + k].values, m) for k in MAT} for nm_, m in (('all', al), ('private', lu == 1), ('public', lu == 2), ('village', lu == 3))}
C['curve_food_grp'] = [share(tf, grp == i) for i in range(5)]
o = np.argsort(-wres); o = o[pop[o] > 0]; cw = np.cumsum(wres[o]) / wres[o].sum()
sel = np.unique(np.r_[np.round(np.geomspace(1, len(o), 160)).astype(int)]) - 1
C['lorenz'] = [[round(100 * (i + 1) / len(o), 4), round(100 * cw[i], 2), round(float(wres[o[i]]), 1)] for i in sel]
print('>500kg 楼', (wres > 500).sum(), '占垃圾', wres[wres > 500].sum() / wres.sum())
g = pd.DataFrame(dict(bg=A.bg, pop=pop, inc=inc)).dropna().query('pop>0').groupby('bg').agg(pop=('pop', 'sum'), inc=('inc', 'first')).sort_values('inc', kind='stable')
g['q'] = (np.ceil(g["pop"].cumsum() / g["pop"].sum() * 5 - 1e-9) - 1).astype(int); qv = A.bg.map(g.q).values
C['income'] = [{k: round(100 * pop[(qv == i) & (A['t_' + k].values <= 10)].sum() / pop[qv == i].sum(), 1) for k in MAT} for i in range(5)]
C['income_rank'] = [round(100 * pop[(qv == i) & ((tf <= 10) | ((rank > 0) & (rank <= 100)))].sum() / pop[qv == i].sum(), 1) for i in range(5)]
print('收入五等分', C['income'][0], C['income'][4], C['income_rank'])
T = lambda p: rd(p).astype(object).where(lambda d: d.notna(), None).values.tolist()
C['district'] = T(B + '非住户与分类型垃圾/18区非住户比例.csv'); C['district_cols'] = list(rd(B + '非住户与分类型垃圾/18区非住户比例.csv').columns)
C['access18'] = T(R + '18区可达性.csv'); C['access18_cols'] = list(rd(R + '18区可达性.csv').columns)
C['comp'] = T(B + '非住户与分类型垃圾/类型比例.csv'); C['policy'] = [[x[0]] + [float(v) for v in x[1:]] for x in tex_table('tab:scenario')]; C['cases'] = [[x[0]] + [float(v) for v in x[1:]] for x in tex_table('tab:cases')]
C['sens'] = T(R + '敏感性.csv'); C['sens_cols'] = list(rd(R + '敏感性.csv').columns)
hg = rd(R + '片区缺口.csv').sort_values('food_超10分吨每日', ascending=False).head(15)
C['hma15'] = hg[['HMA_chi', '区', '人口', 'food_超10分人口%', 'food_超10分吨每日']].values.tolist()
C['reg'] = T(R + '屋苑回收记录/回归结果.csv'); C['regcover'] = T(R + '屋苑回收记录/居民覆盖率.csv')
C['upcum'] = [0] + UP['累计_吨每日'].tolist()
C['up'] = [[int(r_['次序']), r_['地址'], r_['类型'], r_['开放对象'], dcn.get(r_['区'], r_['区']), r_['经度'], r_['纬度'], r_['新增覆盖厨余_吨每日']] for _, r_ in UP.iterrows()]
js('charts.js', 'charts', C)

# ---------- 与论文对照 ----------
pct = lambda m, x: round(100 * pop[x & m].sum() / pop[m].sum(), 1)
def sc(k, tps=False): c_ = (tf <= 10) | ((rank > 0) & (rank <= k)) | (tps & (grp == 1)); return round(food[~c_ & (pop > 0)].sum() / 1000, 1), pct(al, c_), [pct(grp == i, c_) for i in range(5)]
for k in (0, 25, 50, 100, 200, 400): print('加点', k, sc(k), '论文', [x for x in C['policy'] if x[0].startswith('Present' if k == 0 else '%d ' % k)])
print('租置每座一桶', sc(0, True), '再加100点', sc(100, True))
print('10分钟内 %', {k: pct(al, A['t_' + k].values <= 10) for k in MAT}, '厨余5分钟', pct(al, tf <= 5), '住户垃圾', wres.sum() / 1000)
for z in ('石硤尾', '深水埗', '馬鞍山', '中半山', '沙田第一城', '錦田'):
    m = (A.HMA_chi == z).values & (pop > 0); print(z, m.sum(), pop[m].sum(), *[(pct(m, c_), round(food[m & ~c_].sum() / 1000, 1)) for c_ in (tf <= 10, (tf <= 10) | ((rank > 0) & (rank <= 100)))])
print(*C['cases'], sep='\n')
