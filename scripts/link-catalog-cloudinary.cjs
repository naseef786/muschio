const fs=require('fs'), path=require('path'), crypto=require('crypto');
require('../apps/api/node_modules/dotenv').config({path:path.join(__dirname,'../apps/api/.env.local'),quiet:true});
const {PrismaClient}=require('../apps/api/node_modules/@prisma/client');
const db=new PrismaClient();
const manifest=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const cloud=process.env.CLOUDINARY_CLOUD_NAME, key=process.env.CLOUDINARY_API_KEY, secret=process.env.CLOUDINARY_API_SECRET;
if(!cloud||!key||!secret) throw Error('Cloudinary credentials unavailable');
const apply=process.argv.includes('--apply');
const limitArg=process.argv.find(x=>x.startsWith('--limit='));
const limit=limitArg?Number(limitArg.split('=')[1]):Infinity;
const checkpoint=path.join(require('os').tmpdir(),'muschio-image-results.ndjson');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function upload(file,slug){
 const bytes=fs.readFileSync(file);
 const hash=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
 const publicId='muschio/catalog/'+slug+'/'+hash;
 for(let attempt=0;attempt<5;attempt++){
  try{
   const timestamp=Math.floor(Date.now()/1000);
   const sig=crypto.createHash('sha1').update('overwrite=false&public_id='+publicId+'&timestamp='+timestamp+secret).digest('hex');
   const form=new FormData();
   for(const [k,v] of Object.entries({api_key:key,timestamp:String(timestamp),public_id:publicId,overwrite:'false',signature:sig})) form.append(k,v);
   form.append('file',new Blob([bytes],{type:'image/webp'}),path.basename(file));
   const res=await fetch('https://api.cloudinary.com/v1_1/'+encodeURIComponent(cloud)+'/image/upload',{method:'POST',body:form,signal:AbortSignal.timeout(60000)});
   if(!res.ok){if(res.status===429||res.status>=500) throw Error('retry '+res.status);throw Error('permanent '+res.status);}
   const data=await res.json();
   if(!data.secure_url||!data.secure_url.startsWith('https://')) throw Error('invalid upload response');
   return data.secure_url;
  }catch(e){
   if(String(e.message).startsWith('permanent')||attempt===4) throw e;
   await pause(Math.min(15000,700*2**attempt)+Math.random()*500);
  }
 }
}
async function main(){
 const source=manifest.matched.slice(0,limit);
 const slugs=source.map(x=>x.slug);
 const existing=await db.product.findMany({where:{slug:{in:slugs}},select:{slug:true,images:true}});
 const eligible=new Set(existing.filter(x=>x.images.length===1&&x.images[0]==='/product-placeholder.svg').map(x=>x.slug));
 const work=source.filter(x=>eligible.has(x.slug));
 console.log(JSON.stringify({matched:source.length,eligible:work.length,skipped:source.length-work.length,apply}));
 if(!apply) return;
 let cursor=0, linked=0, failed=0, batch=[];
 let chain=Promise.resolve();
 async function flush(){
  if(!batch.length)return;
  const current=batch;batch=[];
  chain=chain.then(async()=>{
   const result=await db.$executeRawUnsafe(`UPDATE "Product" p SET images=x.images,"updatedAt"=now() FROM jsonb_to_recordset($1::jsonb) AS x(slug text,images text[]) WHERE p.slug=x.slug AND p.images=ARRAY['/product-placeholder.svg']::text[]`,JSON.stringify(current));
   linked+=result;
  });
  await chain;
 }
 async function worker(){
  for(;;){
   const i=cursor++; if(i>=work.length)return;
   const item=work[i];
   try{
    const images=[];
    for(const f of item.files) images.push(await upload(f,item.slug));
    fs.appendFileSync(checkpoint,JSON.stringify({slug:item.slug,images})+'\n');
    batch.push({slug:item.slug,images});
    if(batch.length>=20) await flush();
   }catch(e){failed++;console.log('Failed',item.slug,String(e.message).slice(0,80));}
   if((i+1)%50===0) console.log('Processed',i+1,'of',work.length);
  }
 }
 await Promise.all(Array.from({length:8},worker));
 await flush();await chain;
 console.log(JSON.stringify({linked,failed,checkpoint}));
 if(failed)process.exitCode=1;
}
main().catch(e=>{console.error('Image phase failed',e.code||e.name,String(e.message).slice(0,120));process.exitCode=1}).finally(()=>db.$disconnect());