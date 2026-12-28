import sys,zipfile,xml.etree.ElementTree as E,json,collections,decimal
p=sys.argv[1]; z=zipfile.ZipFile(p); n={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
ss=[''.join(t.text or '' for t in s.findall('.//m:t',n)) for s in E.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si',n)] if 'xl/sharedStrings.xml' in z.namelist() else []
rows=[]
for row in E.fromstring(z.read('xl/worksheets/sheet1.xml')).findall('.//m:row',n):
 d={}
 for c in row.findall('m:c',n):
  v=c.findtext('m:v','',n)
  if c.get('t')=='s' and v: v=ss[int(v)]
  elif c.get('t')=='inlineStr': v=''.join(q.text or '' for q in c.findall('.//m:t',n))
  d[''.join(filter(str.isalpha,c.get('r','')))]=v.strip()
 rows.append(d)
h=rows[0]; data=[{h[k]:v for k,v in r.items() if k in h} for r in rows[1:] if any(r.values())]
for k in ['sku','slug']:
 groups=collections.defaultdict(list)
 for i,r in enumerate(data,2): groups[r.get(k,'')].append((i,r.get('sku'),r.get('slug'),r.get('volumeMl'),r.get('isDefaultVariant')))
 dup=[v for v in groups.values() if len(v)>1]
 print(k,'duplicate groups',len(dup),'examples',ascii(dup[:5]))
for k in ['volumeMl','concentration','gender','originalPriceAed','offerPriceAed']:
 vals=collections.Counter(r.get(k,'') for r in data)
 if k=='volumeMl': print(k,sorted(vals.items(),key=lambda x:float(x[0] or 0)))
 elif k in ['concentration','gender']: print(k,vals)
 else: print(k,'zero or empty',sum(v for a,v in vals.items() if not a or float(a)<=0))
with open(sys.argv[2],'w',encoding='utf8') as f: json.dump(data,f,ensure_ascii=False)