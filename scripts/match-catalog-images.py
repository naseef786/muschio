import os,sys,json,re,unicodedata,collections,difflib
from pathlib import Path
def norm(s):
 s=s.replace('’',"'").replace('‘',"'").replace('ʼ',"'")
 s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
 return ' '.join(re.findall('[a-z0-9]+',s))
def reduced(s):
 return ' '.join(w for w in norm(s).split() if w not in {'edp','edt','edc','extrait','de','parfum','eau','cologne','toilette','for','men','man','women','woman','unisex','pour','homme','femme'})
rows=json.load(open(sys.argv[1],encoding='utf8')); root=Path(sys.argv[2])
aliases={'bdk parfums':'bdk','boadicea the victorious':'boadicea','dolce gabbana':'d g','dolce and gabbana':'d g','jean paul gaultier':'jpg','yves saint laurent':'ysl','kilian paris':'kilian','by kilian':'kilian','roja':'roja parfums','armani prive':'armani','giorgio armani':'armani','liquides imaginaires':'liquid imagineries','liquid imaginaries':'liquid imagineries','jo malone london':'jo malone','vilhelm parfumerie':'vilhelm parfumeries','nicolai parfumeur createur':'nicolai','maison francis kurkdjian paris':'maison francis kurkdjian','micallef':'m micallef','unique e luxury':'uniquee luxury','unique luxury':'uniquee luxury','superz':'superz budapest'}
folders={norm(p.name):p for p in root.iterdir() if p.is_dir()}
groups=collections.defaultdict(lambda:collections.defaultdict(list))
for brand,folder in folders.items():
 for f in folder.iterdir():
  if f.suffix.lower() not in {'.webp','.jpg','.jpeg','.png'}: continue
  stem=re.sub(r'\s+[XYZ]$','',f.stem,flags=re.I)
  groups[brand][norm(stem)].append(str(f))
products={}
for r in rows: products.setdefault(r['slug'],r)
result=[]; unmatched=[]; brandmiss=collections.Counter()
for slug,r in products.items():
 b=norm(r['brand']); b=aliases.get(b,b)
 if b not in groups:
  brandmiss[r['brand']]+=1; unmatched.append({'slug':slug,'reason':'brand','brand':r['brand'],'name':r['nameEn']});continue
 g=groups[b]; name=norm(r['nameEn'])
 # Strip the brand prefix when it appears in a product title.
 if name.startswith(b+' '): name=name[len(b)+1:]
 exact=[k for k in g if k==name]
 if len(exact)==1: key=exact[0]; method='exact'
 else:
  def canonical(v):
   v=re.sub(r'\b(sample)\b','',v)
   if b=='armani': v=re.sub(r'^prive\s+','',v)
   if b=='maison margiela': v=re.sub(r'^replica\s+','',v)
   if b=='bvlgari': v=re.sub(r'^(le gemme|allegra)\s+','',v)
   if b=='jpg': v=re.sub(r'^gaultier\s+','',v)
   if b=='xerjoff': v=re.sub(r'^1861\s+','',v)
   if b=='guerlain': v=re.sub(r'^absolus allegoria\s+','',v)
   if b=='chanel' and v=='n 5': v='no 5'
   v=re.sub(r'\bessence de parfum\b','',v)
   v=v.replace('fuidity','fluidity')
   if b=='maison francis kurkdjian':
    v=v.replace('baccarat rouge 540','baccarat')
    v=v.replace('l homme a la rose','a la rose homme')
   if b=='amouage':
    v=re.sub(r'^opus (vii|xiv|xvi) (reckless leather|royal tobacco|timber)\b',lambda m: m.group(2) if m.group(2) in {'royal tobacco'} else 'opus '+m.group(1),v)
   v=re.sub(r'\s+',' ',v).strip()
   return reduced(v).replace(' ','')
  red=canonical(name); candidates=[k for k in g if canonical(k)==red and red]
  if len(candidates)>1:
   source_extrait='extrait' in name.split()
   candidates=[k for k in candidates if ('extrait' in k.split())==source_extrait]
  if len(candidates)==1: key=candidates[0];method='normalized'
  else:
   unmatched.append({'slug':slug,'reason':'ambiguous' if candidates else 'name','brand':r['brand'],'name':r['nameEn'],'candidates':candidates[:8],'near':difflib.get_close_matches(name,list(g),n=3,cutoff=.55)});continue
  # Require concentration/gender markers to agree when present in both.
  def markers_for(v):
   return v.replace('extrait de parfum','extrait').replace('eau de parfum','edp').replace('eau de toilette','edt').replace('eau de cologne','edc').split()
  for markers in [{'edp','edt','edc','extrait','intense','elixir','parfum'},{'men','man','women','woman','homme','femme'}]:
   a=set(markers_for(name))&markers; c=set(markers_for(key))&markers
   if a and c and not a&c:
    key=None;break
  if key is None:
   unmatched.append({'slug':slug,'reason':'markers','brand':r['brand'],'name':r['nameEn']});continue
  important={'intense','intensely','elixir','absolu','exclusif','extreme','neo'}
  required=set(name.split())&important
  if not required.issubset(set(key.split())):
   unmatched.append({'slug':slug,'reason':'missing-variant-marker','brand':r['brand'],'name':r['nameEn']});continue
 result.append({'slug':slug,'brand':r['brand'],'name':r['nameEn'],'key':b+'/'+key,'method':method,'files':sorted(g[key])})
# Never assign the same photo group to different product slugs automatically.
owners=collections.defaultdict(list)
for r in result: owners[r['key']].append(r['slug'])
safe=[]
for r in result:
 if len(owners[r['key']])>1: unmatched.append({**r,'reason':'shared-photo','otherSlugs':owners[r['key']]})
 else: safe.append(r)
json.dump({'matched':safe,'unmatched':unmatched},open(sys.argv[3],'w',encoding='utf8'),ensure_ascii=False,indent=2)
print('matched',len(safe),'unmatched',len(unmatched),'files',sum(len(r['files']) for r in safe),'reasons',dict(collections.Counter(r['reason'] for r in unmatched)),'brands',dict(brandmiss))
for r in unmatched[:18]: print(r.get('brand'),r.get('name'),r['reason'],r.get('near',[])[:2])
