const fs=require('fs'), {randomUUID}=require('crypto');
require('../apps/api/node_modules/dotenv').config({path:require('path').join(__dirname,'../apps/api/.env.local'),quiet:true});
const {PrismaClient}=require('../apps/api/node_modules/@prisma/client');
const p=new PrismaClient();
const slug=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const rows=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const groups=new Map(), used=new Set();
for(const r of rows){
 if(!r.sku||!r.slug||!r.nameEn||!r.brand||!(Number(r.originalPriceAed)>0)) throw Error('Invalid workbook row');
 let sku=r.sku;
 if(used.has(sku)) sku=sku+'-'+(r.volumeMl?Number(r.volumeMl):'UNKNOWN');
 if(used.has(sku)) throw Error('Duplicate SKU after disambiguation');
 used.add(sku);
 if(!groups.has(r.slug)) groups.set(r.slug,[]);
 groups.get(r.slug).push({...r,sku});
}
const products=[], variants=[], notes=[], profiles=[], perfumers=[];
for(const [s,rs] of groups){
 const r=rs[0], id=randomUUID(), bs=slug(r.brand);
 const valid=['EAU_DE_PARFUM','EXTRAIT_DE_PARFUM','EAU_DE_TOILETTE','EAU_DE_COLOGNE','PARFUM_OIL','ATTAR','DISCOVERY_SET'];
 const uncertain=!valid.includes(r.concentration)||rs.some(v=>!Number.isInteger(Number(v.volumeMl))||Number(v.volumeMl)<=0);
 products.push({id,slug:s,nameEn:r.nameEn,nameAr:r.nameAr||r.nameEn,brand:r.brand,brandSlug:bs,taglineEn:r.taglineEn||null,taglineAr:r.taglineAr||null,descriptionEn:r.descriptionEn||'',descriptionAr:r.descriptionAr||'',metaTitleEn:r.metaTitle||null,metaDescriptionEn:r.metaDescription||null,concentration:valid.includes(r.concentration)?r.concentration:'EAU_DE_PARFUM',gender:['MEN','WOMEN','UNISEX'].includes(r.gender)?r.gender:'UNISEX',releaseYear:Number(r.releaseYear)||null,countryOfOrigin:r.countryOfOrigin||null,featured:/^(1|true|yes)$/i.test(r.isFeatured),published:!uncertain&&r.status!=='DRAFT'&&r.status!=='ARCHIVED',images:['/product-placeholder.svg']});
 const di=Math.max(0,rs.findIndex(x=>/^(1|true|yes)$/i.test(x.isDefaultVariant)));
 rs.forEach((v,i)=>{
  const vol=Number(v.volumeMl)||0, orig=Number(v.originalPriceAed), offer=Number(v.offerPriceAed), sale=offer>0&&offer<orig;
  variants.push({id:randomUUID(),productId:id,sku:v.sku,volumeMl:Number.isInteger(vol)?vol:0,volume:vol?vol+'ml':null,sizeLabelEn:vol?vol+'ml':'Size not specified',sizeLabelAr:vol?vol+' مل':'الحجم غير محدد',price:String(sale?offer:orig),compareAtPrice:sale?String(orig):null,discountPrice:sale?String(offer):null,costPrice:String(Number(v.costPriceAed)||0),isDefault:i===di,isSampleVial:vol>0&&vol<=5,stock:Number(v.sealedStock)||0});
 });
 for(const [field,position] of [['topNotes','TOP'],['heartNotes','HEART'],['baseNotes','BASE']]){
  for(const name of new Set((r[field]||'').split(',').map(x=>x.trim()).filter(Boolean))){const key=slug(name);if(key)notes.push({productId:id,name,key,position});}
 }
 for(const name of new Set((r.scentProfiles||'').split(',').map(x=>x.trim()).filter(Boolean))){const key=slug(name);if(key)profiles.push({productId:id,name,key});}
 for(const name of new Set((r.perfumer||'').split(',').map(x=>x.trim()).filter(Boolean))){const key=slug(name);if(key)perfumers.push({productId:id,name,key});}
}
if(!process.argv.includes('--apply')){console.log(JSON.stringify({rows:rows.length,products:products.length,variants:variants.length,notes:notes.length,profiles:profiles.length,perfumers:perfumers.length,drafts:products.filter(x=>!x.published).length}));process.exit(0);}
const q=(sql,data,db)=>db.$executeRawUnsafe(sql,JSON.stringify(data));
const rec='jsonb_to_recordset($1::jsonb)';
(async()=>{try{
 await p.$transaction(async db=>{
  await q(`INSERT INTO "Brand" (id,name,slug,type,"updatedAt") SELECT gen_random_uuid()::text,name,"brandSlug",'NICHE',now() FROM (SELECT DISTINCT "brand" AS name,"brandSlug" FROM ${rec} AS x(brand text,"brandSlug" text)) t ON CONFLICT (slug) DO NOTHING`,products,db);
  await q(`INSERT INTO "Product" (id,slug,"nameEn","nameAr","brandId","taglineEn","taglineAr","descriptionEn","descriptionAr","metaTitleEn","metaDescriptionEn",concentration,gender,"releaseYear","countryOfOrigin","isFeatured","isPublished",images,"updatedAt") SELECT x.id,x.slug,x."nameEn",x."nameAr",b.id,x."taglineEn",x."taglineAr",x."descriptionEn",x."descriptionAr",x."metaTitleEn",x."metaDescriptionEn",x.concentration::"Concentration",x.gender::"GenderCategory",x."releaseYear",x."countryOfOrigin",x.featured,x.published,x.images,now() FROM ${rec} AS x(id text,slug text,"nameEn" text,"nameAr" text,"brandSlug" text,"taglineEn" text,"taglineAr" text,"descriptionEn" text,"descriptionAr" text,"metaTitleEn" text,"metaDescriptionEn" text,concentration text,gender text,"releaseYear" int,"countryOfOrigin" text,featured boolean,published boolean,images text[]) JOIN "Brand" b ON b.slug=x."brandSlug" ON CONFLICT (slug) DO NOTHING`,products,db);
  const existing=await db.$queryRawUnsafe('SELECT id,slug FROM "Product" WHERE slug IN (SELECT value->>\'slug\' FROM jsonb_array_elements($1::jsonb))',JSON.stringify(products));
  const ids=new Map(existing.map(x=>[x.slug,x.id])); const remap=new Map(products.map(x=>[x.id,ids.get(x.slug)]));
  for(const list of [variants,notes,profiles,perfumers]) for(const x of list) x.productId=remap.get(x.productId);
  await q(`INSERT INTO "ProductVariant" (id,"productId",sku,volume,"volumeMl","sizeLabelEn","sizeLabelAr","costPrice",price,"compareAtPrice","discountPrice","isDefault","isSampleVial","updatedAt") SELECT id,"productId",sku,volume,"volumeMl","sizeLabelEn","sizeLabelAr","costPrice"::numeric,price::numeric,"compareAtPrice"::numeric,"discountPrice"::numeric,"isDefault","isSampleVial",now() FROM ${rec} AS x(id text,"productId" text,sku text,volume text,"volumeMl" int,"sizeLabelEn" text,"sizeLabelAr" text,"costPrice" text,price text,"compareAtPrice" text,"discountPrice" text,"isDefault" boolean,"isSampleVial" boolean) ON CONFLICT (sku) DO NOTHING`,variants,db);
  await q(`INSERT INTO "Inventory" (id,"variantId","sealedQuantity","testerQuantity","updatedAt") SELECT gen_random_uuid()::text,v.id,x.stock,0,now() FROM ${rec} AS x(sku text,stock int) JOIN "ProductVariant" v ON v.sku=x.sku ON CONFLICT ("variantId") DO NOTHING`,variants,db);
  await q(`INSERT INTO "Note" (id,"nameEn","nameAr","slugEn","slugAr","updatedAt") SELECT gen_random_uuid()::text,name,name,key,key,now() FROM (SELECT DISTINCT ON (key) name,key FROM ${rec} AS x(name text,key text) ORDER BY key) t ON CONFLICT DO NOTHING`,notes,db);
  await q(`INSERT INTO "ProductNote" (id,"productId","noteId",position) SELECT gen_random_uuid()::text,x."productId",n.id,x.position::"NotePosition" FROM ${rec} AS x("productId" text,key text,position text) JOIN "Note" n ON n."slugEn"=x.key ON CONFLICT DO NOTHING`,notes,db);
  await q(`INSERT INTO "ScentProfile" (id,"nameEn","nameAr",slug,"updatedAt") SELECT gen_random_uuid()::text,name,name,key,now() FROM (SELECT DISTINCT ON (key) name,key FROM ${rec} AS x(name text,key text) ORDER BY key) t ON CONFLICT (slug) DO NOTHING`,profiles,db);
  await q(`INSERT INTO "ProductScentProfile" (id,"productId","scentProfileId") SELECT gen_random_uuid()::text,x."productId",s.id FROM ${rec} AS x("productId" text,key text) JOIN "ScentProfile" s ON s.slug=x.key ON CONFLICT DO NOTHING`,profiles,db);
  await q(`INSERT INTO "Perfumer" (id,name,slug,"updatedAt") SELECT gen_random_uuid()::text,name,key,now() FROM (SELECT DISTINCT ON (key) name,key FROM ${rec} AS x(name text,key text) ORDER BY key) t ON CONFLICT (slug) DO NOTHING`,perfumers,db);
  await q(`INSERT INTO "ProductPerfumer" (id,"productId","perfumerId") SELECT gen_random_uuid()::text,x."productId",p.id FROM ${rec} AS x("productId" text,key text) JOIN "Perfumer" p ON p.slug=x.key ON CONFLICT DO NOTHING`,perfumers,db);
 },{timeout:120000,maxWait:15000});
 console.log('Committed catalog',JSON.stringify({products:await p.product.count({where:{slug:{in:products.map(x=>x.slug)}}}),variants:await p.productVariant.count({where:{sku:{in:variants.map(x=>x.sku)}}})}));
}catch(e){console.error('Import failed',e.code||e.name,String(e.message).replace(/postgres[^ ]+/g,'[redacted]').slice(-700));process.exitCode=1;}finally{await p.$disconnect();}})();

