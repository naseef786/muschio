const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
require('../apps/api/node_modules/dotenv').config({path:path.join(__dirname,'../apps/api/.env.local'),quiet:true});
const { PrismaClient } = require('../apps/api/node_modules/@prisma/client');
const db = new PrismaClient();
const dir = path.join(__dirname,'../docs/assets/scent-profiles');
const apply = process.argv.includes('--apply');
const cloud = process.env.CLOUDINARY_CLOUD_NAME;
const key = process.env.CLOUDINARY_API_KEY;
const secret = process.env.CLOUDINARY_API_SECRET;
async function main() {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.webp'));
  const profiles = await db.scentProfile.findMany({select:{slug:true,imageUrl:true}});
  const families = await db.scentFamily.findMany({select:{slug:true,imageUrl:true}});
  const targets = files.map(file => {
    const slug = path.basename(file,'.webp');
    return {file,slug,profile:profiles.find(x=>x.slug===slug),family:families.find(x=>x.slug===slug)};
  }).filter(x=>x.profile||x.family);
  console.log(JSON.stringify({assets:files.length,matched:targets.length,apply}));
  if (!apply) return;
  if (!cloud || !key || !secret || process.env.CLOUDINARY_WRITES_ENABLED !== 'true') throw Error('Cloudinary writes are not enabled');
  await Promise.all(targets.map(async item => {
    const bytes = fs.readFileSync(path.join(dir,item.file));
    const hash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
    const publicId = 'muschio/scent-families/'+item.slug+'-'+hash;
    if ((!item.profile || item.profile.imageUrl?.includes('/'+publicId+'.')) &&
        (!item.family || item.family.imageUrl?.includes('/'+publicId+'.'))) return;
    const timestamp = String(Math.floor(Date.now()/1000));
    const signature = crypto.createHash('sha1').update('overwrite=false&public_id='+publicId+'&timestamp='+timestamp+secret).digest('hex');
    const form = new FormData();
    for (const [k,v] of Object.entries({api_key:key,timestamp,public_id:publicId,overwrite:'false',signature})) form.append(k,v);
    form.append('file',new Blob([bytes],{type:'image/webp'}),item.file);
    const response = await fetch('https://api.cloudinary.com/v1_1/'+encodeURIComponent(cloud)+'/image/upload',{method:'POST',body:form,signal:AbortSignal.timeout(30000)});
    const data = await response.json();
    if (!response.ok || !data.secure_url?.startsWith('https://res.cloudinary.com/')) throw Error('Upload failed for '+item.slug+' ('+response.status+')');
    await db.$transaction(async tx => {
      if (item.profile) await tx.scentProfile.updateMany({where:{slug:item.slug,imageUrl:item.profile.imageUrl},data:{imageUrl:data.secure_url}});
      if (item.family) await tx.scentFamily.updateMany({where:{slug:item.slug,imageUrl:item.family.imageUrl},data:{imageUrl:data.secure_url}});
    });
    console.log(JSON.stringify({slug:item.slug,url:data.secure_url}));
  }));
}
main().catch(e=>{console.error('Publishing failed',e.code||e.name,String(e.message).slice(0,120));process.exitCode=1;}).finally(()=>db.$disconnect());
