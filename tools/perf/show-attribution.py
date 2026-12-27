import sys,json
d=json.load(open(sys.argv[1]))
for name,v in d.items():
  if not isinstance(v,dict): continue
  print(f"{name}: base {v['baselineMs']} end {v.get('baselineEndMs')} | calls main {v['calls']['main']} shadow {v['calls']['shadow']} refl {v['calls']['reflection']} | tri main {v['triangles']['main']} refl {v['triangles']['reflection']} | unstable {v.get('unstable')}")
  print('   ', ', '.join(f'{k} {val}%' for k,val in v.get('savedPercent',{}).items()))
