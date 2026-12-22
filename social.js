const authBox=document.createElement('dialog')
document.body.append(authBox)
const controls=document.createElement('div')
controls.className='row'
controls.style.cssText='flex-wrap:wrap;margin:12px 0'
$('#feed').before(controls)
let me=null,following=[],bio='',more=false
const sign=()=>t('Kirish','Sign in','Войти'),join=()=>t('Ro‘yxatdan o‘tish','Register','Регистрация')
const del=()=>t('O‘chirish','Delete','Удалить')
const send=()=>t('Yuborish','Send','Отправить')
async function apiCall(path,method='GET',data){
 const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json','X-Nexora':'1'},body:JSON.stringify(data)})
 if(!res.ok)throw Error(({401:t('Login yoki parol xato. Qayta kiring.','Please sign in again. Check your credentials.','Проверьте логин и пароль.'),409:t('Bu nom band','Username taken','Имя занято'),422:t('Maydonlarni tekshiring','Check your input','Проверьте данные'),429:t('Bir daqiqa kuting','Wait a minute','Подождите минуту')})[res.status]||'HTTP '+res.status)
 return res.json()
}
function report(e){alert(e.message)}
async function sync(append=false){
 let data=await apiCall('feed'+(append?'?before='+live.at(-1).id:''))
 me=data.me;following=data.following;bio=data.bio
 more=data.posts.length===50
 live=(append?live:[]).concat(data.posts.map(p=>({...p,id:String(p.id),date:p.created.slice(0,10),full:p.body.slice(220)})))
 mode='ok';render()
}
function account(register=false){
 authBox.innerHTML=`<form><div class="row split"><h2>${me?'@'+me:register?join():sign()}</h2><button type="button" data-action="close">×</button></div>
 ${me?'<textarea maxlength="240" placeholder="Bio">'+esc(bio)+'</textarea>':`<input aria-label="Username" autocomplete="username" required pattern="[a-zA-Z0-9_]{3,24}" placeholder="${t('Foydalanuvchi','Username','Имя')} · A–Z, 0–9, _ (3–24)">
 <input type="password" autocomplete="${register?'new-password':'current-password'}" required minlength="8" maxlength="128" placeholder="${t('Parol','Password','Пароль')} (8–128)">`}
 <button class="primary">${me?t('Saqlash','Save','Сохранить'):register?join():sign()}</button>
 <button type="button" data-action="${me?'logout':register?'login':'register'}">${me?t('Chiqish','Log out','Выйти'):register?sign():join()}</button></form>`
 authBox.querySelector('form').onsubmit=async e=>{
   e.preventDefault()
   const fields=e.target.elements
   try{
    if(me)await apiCall('profile','POST',{bio:fields[1].value})
    else await apiCall(register?'register':'login','POST',{name:fields[1].value,password:fields[2].value})
    authBox.close();authBox.innerHTML='';await sync()
   }catch(e){report(e)}
 }
 if(!authBox.open)authBox.showModal()
}
function socialUI(){
 controls.innerHTML=`<button class="primary" data-action="login">${me?'@'+me:sign()}</button>
 ${me?'<button data-action="following" class="'+(filter==='following'?'active':'')+'">'+t('Obunalar','Following','Подписки')+' · '+following.length+'</button>':'<button data-action="register">'+join()+'</button>'}
 <button class="end" data-action="refresh">↻ ${t('Yangilash','Refresh','Обновить')}</button>`
 $('aside p').textContent=t('Post va izohlar ochiq. Shaxsiy ma’lumotlaringizni yozmang.','Posts and replies are public. Keep personal details private.','Посты и комментарии публичны. Не публикуйте личные данные.')
 if(filter==='following')$('h1').textContent=t('Obunalar','Following','Подписки')
 $('#status').innerHTML=more?'<button data-action="more">'+t('Yana yuklash','Load more','Загрузить ещё')+'</button>':''
}
function actions(p){
 const id=p.id
 return `<button aria-label="Upvote" class="${p.mine===1?'active':''}" data-action="vote" data-id="${id}" data-value="${p.mine===1?0:1}">▲</button><b>${p.score}</b><button aria-label="Downvote" class="${p.mine===-1?'active':''}" data-action="vote" data-id="${id}" data-value="${p.mine===-1?0:-1}">▼</button>
 <button data-action="thread" data-id="${id}">${icon('chat')}${p.comments}</button>
 ${p.author===me?'<button data-action="posts" data-id="'+id+'">'+del()+'</button>':'<button data-action="follow" data-id="'+p.author+'">'+(following.includes(p.author)?t('Obunani bekor qilish','Unfollow','Отписаться'):t('Obuna','Follow','Подписаться'))+'</button>'}`
}
async function thread(id){
 const list=await apiCall('posts/'+id+'/comments')
 const box=$('#thread'+id)
 if(!box)return
 box.innerHTML=list.map(c=>`<div class="full"><b>@${c.author}</b> · ${c.created} UTC<br>${esc(c.body)}${c.author===me?'<button data-action="comments" data-id="'+c.id+'" data-parent="'+id+'">'+del()+'</button>':''}</div>`).join('')+(me?`<form><textarea required maxlength="2000" placeholder="${t('Izoh','Comment','Комментарий')}"></textarea><button class="primary">${send()}</button></form>`:'<button data-action="login">'+sign()+'</button>')
 if(me)box.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  try{await apiCall('posts/'+id+'/comments','POST',{body:e.target.elements[0].value});await sync();await thread(id)}catch(e){report(e)}
 }
}
document.addEventListener('click',async e=>{
 const d=e.target.closest('button')?.dataset
 if(!d?.action)return
 const {action,id}=d
 try{
 if(action==='close')return authBox.close()
 if(action==='login'||action==='register')return account(action==='register')
 if(action==='refresh'||action==='more')return await sync(action==='more')
 if(action==='thread'){
  let target=$('#thread'+id)
  if(target.innerHTML)target.innerHTML=''
  else await thread(id)
  return
 }
 if(!me)return account()
 if(action==='following'){filter='following';$('#query').value='';render();return}
 if(action==='logout'){await apiCall('logout','POST');authBox.close();filter='all'}
 if(action==='follow')await apiCall('follow/'+id+'?enabled='+!following.includes(id),'PUT')
 if(action==='vote')await apiCall('posts/'+id+'/vote?value='+d.value,'PUT')
 if(action==='comments'||action==='posts'){
  if(!confirm(del()+'?'))return
  await apiCall(action+'/'+id,'DELETE')
 }
 await sync()
 if(d.parent)await thread(d.parent)
 }catch(e){report(e)}
})
async function publish(){
 await apiCall('posts','POST',{title:$('#title').value,body:$('dialog textarea').value,topic:$('#topic').value})
 $('dialog').close();filter='all';$('#query').value='';$('#sort').selectedIndex=0;await sync()
}
