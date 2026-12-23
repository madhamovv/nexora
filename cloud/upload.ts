import { createClient } from 'npm:@supabase/supabase-js@2'
import {clean} from './clean.js'
const headers={'Access-Control-Allow-Origin':'https://nexoraforum.vercel.app','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-retry-count','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'}
const reply=(status:number,path='')=>Response.json({path},{headers,status})
const types:Record<string,string>={jpg:'image/jpeg',mp4:'video/mp4',webm:'video/webm',stl:'model/stl','3mf':'model/3mf'}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
 if(!token||req.method!=='POST')return reply(401)
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data:{user},error}=await db.auth.getUser(token)
 if(error||!user)return reply(401)
 const ext=new URL(req.url).searchParams.get('ext')||''
 if(!Object.hasOwn(types,ext)||!req.body)return reply(415)
 if(!(await db.from('profiles').select('id').eq('id',user.id).maybeSingle()).data)return reply(403)
 try{
  let size=0
  const reader=req.body.getReader(),chunks=[]
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   size+=value.length
   if(size>20971520)return reply(413)
   chunks.push(value)
  }
  const bytes=await clean(ext,new Uint8Array(await new Blob(chunks).arrayBuffer()))
  if(!bytes.length||bytes.length>20971520)return reply(413)
  const path=user.id+'/'+crypto.randomUUID()+'.'+ext
  const result=await db.storage.from('nexora-media').upload(path,bytes,{contentType:types[ext],upsert:false})
  return result.error?reply(503):reply(201,path)
 }catch{return reply(422)}
})
