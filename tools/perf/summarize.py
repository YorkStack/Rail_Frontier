import json,sys
d=json.loads(sys.stdin.read().strip().splitlines()[-1])
for k,v in d.items():
  if isinstance(v,dict): print(f"{k:26s} main {v['calls']['main']:4d} shadow {v['calls']['shadow']:3d} refl {v['calls']['reflection']:3d} | tri main {v['triangles']['main']/1e6:.2f}M refl {v['triangles']['reflection']/1e6:.2f}M | p50 {v['frameP50Ms']:.1f} p95 {v['frameP95Ms']:.1f} over20 {v['framesOver20Ms']:3d} submit95 {v['renderP95Ms']:.1f} | gpu med {v['gpuMedianMs']:.1f} burst {v['burstMs']:.2f}")
  else: print(k,str(v)[:1500])
