import { withSupabase } from 'npm:@supabase/server@1'

// This endpoint never accepts an email, a redirect, a role, or arbitrary metadata.
const cors = {
  'Access-Control-Allow-Origin': 'https://nexoraforum.vercel.app',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control':'no-store'
}
const result = (code:string,status:number) => Response.json({code},{status,headers:cors})
const handle = withSupabase({auth:'publishable'},async (req,ctx)=>{
 const origin=req.headers.get('origin')
 if(origin && origin!==cors['Access-Control-Allow-Origin'])return result('origin',403)
 if(req.method!=='POST')return result('method',405)
 if(Number(req.headers.get('content-length')??0)>2048 || !req.headers.get('content-type')?.includes('application/json'))return result('input',400)
 const input=await req.json().catch(()=>null)
 const name=input?.name
 const password=input?.password
 if(typeof name!=='string'||!/^[a-z0-9_]{3,24}$/.test(name)||typeof password!=='string'||password.length<8||new TextEncoder().encode(password).length>72)return result('input',400)
 if(['admin','administrator','support','moderator','nexora','nexora_lab','nexoraforum'].includes(name))return result('taken',409)
 const db=ctx.supabaseAdmin
 const source=req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||'unknown'
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source+'|'+new Date().toISOString().slice(0,10)+'|'+Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')))
 const fingerprint_key=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
 const slot=await db.rpc('take_signup_slot',{fingerprint_key})
 if(slot.error)return result('unavailable',503)
 if(!slot.data)return result('slow',429)
 const lookup=await db.from('profiles').select('id').eq('name',name).maybeSingle()
 if(lookup.error)return result('unavailable',503)
 if(lookup.data)return result('taken',409)
 // Reserved .invalid domain. This is an internal login ID, not proof of email ownership.
 const {error}=await db.auth.admin.createUser({
   email:'nx-'+name+'@accounts.invalid',password,email_confirm:true,
   app_metadata:{nexora_mode:'username',handle:name}
 })
 if(error)return ['email_exists','user_already_exists'].includes(error.code||'')?result('taken',409):result('signup_failed',400)
 return result('created',201)
})
Deno.serve(req=>req.method==='OPTIONS'?new Response(null,{headers:cors}):handle(req))
