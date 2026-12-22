import {createClient} from '@supabase/supabase-js'
const db=createClient(CLOUD_URL,CLOUD_KEY)
let uid
async function read(request){
 const {data,error}=await request
 if(error)throw error
 return data
}
async function apiCall(path,method='GET',data){
 if(path==='register'||path==='login'){
  const {email,password}=data
  if(path==='register'){
   const result=await read(db.auth.signUp({email,password,options:{data:{handle:data.name.toLowerCase()},emailRedirectTo:location.origin+'/'}}))
   if(!result.session)alert(t('Emaildagi havolani tasdiqlang, so‘ng Nexora’ga qaytib kiring.','Confirm your email and return here to sign in.','Подтвердите почту и вернитесь для входа.'))
   return
  }
  return read(db.auth.signInWithPassword({email,password}))
 }
 if(path==='logout')return read(db.auth.signOut({scope:'local'}))
 if(path.startsWith('feed')){
  const {session}=await read(db.auth.getSession())
  uid=session?.user.id
  let profile=null,subs=[]
  if(uid){
   profile=await read(db.from('profiles').select().eq('id',uid).maybeSingle())
   if(!profile){
    let name=session.user.user_metadata.handle
    while(!profile){
     if(!/^[a-z0-9_]{3,24}$/.test(name||'')){
      name=prompt(t('Boshqa nom tanlang (a-z, 0-9, _, 3–24)','Choose another username (a-z, 0-9, _, 3–24)','Выберите другое имя (a-z, 0-9, _, 3–24)'))?.toLowerCase()
      if(!name){await db.auth.signOut({scope:'local'});return apiCall('feed')}
      if(!/^[a-z0-9_]{3,24}$/.test(name))continue
     }
     try{profile=await read(db.from('profiles').insert({name}).select().single())}
     catch(err){if(err.code!=='23505')throw err;name='';profile=await read(db.from('profiles').select().eq('id',uid).maybeSingle())}
    }
   }
   subs=await read(db.from('follows').select('target,profiles!follows_target_fkey(name)').eq('fan',uid))
  }
  let query=db.from('timeline').select().order('id',{ascending:false}).limit(50)
  if(path.includes('='))query=query.lt('id',Number(path.split('=')[1]))
  return {posts:await read(query),me:profile?.name,bio:profile?.bio,following:subs.map(s=>s.profiles.name)}
 }
 if(path==='profile')return read(db.from('profiles').update(data).eq('id',uid))
 if(path==='posts')return read(db.from('posts').insert(data))
 const [kind,id,sub]=path.split('/')
 if(method==='DELETE')return read(db.from(kind).delete().eq('id',id))
 if(kind==='follow'){
  const target=live.find(p=>p.author===id.split('?')[0]).author_id
  return read(id.endsWith('=true')?db.from('follows').insert({target}):db.from('follows').delete().eq('target',target).eq('fan',uid))
 }
 if(sub==='comments'){
  if(method==='POST')return read(db.from('comments').insert({...data,post:Number(id)}))
  return (await read(db.from('comments').select('*,profiles(name)').eq('post',id).order('id'))).map(c=>({...c,author:c.profiles.name,created:c.created.slice(0,16).replace('T',' ')}))
 }
 const value=Number(sub.split('=')[1])
 return read(value?db.from('votes').upsert({post:Number(id),author_id:uid,value}):db.from('votes').delete().eq('post',id).eq('author_id',uid))
}
