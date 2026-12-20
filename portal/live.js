/* Live classroom. The existing conference remains the sole owner of media and permissions. */
(() => {
'use strict'
const id=location.pathname.slice(1).replace(/\/$/,'')
if(!/^[a-f0-9]{48}$/.test(id))return
const ticket=JSON.parse(sessionStorage.getItem('meet.class.'+id)||'null')
if(!ticket?.jwt||ticket.expires<=Date.now())return
document.documentElement.classList.add('meet-session')
const cfg=window.config, en=ticket.lang==='en'
const t=(fa,english)=>en?english:fa
const allowed=k=>!cfg.toolbarButtons||cfg.toolbarButtons.includes(k)
const number=n=>n.toLocaleString(en?'en':'fa')
const names=[t('افراد','People'),t('ارائه','Stage'),t('دوربین‌ها','Cameras'),t('گفت‌وگو','Chat'),t('یادداشت شخصی','Personal notes')]
const presets=[
 [[72,0,28,55],[0,0,72,75],[0,75,72,25],[72,55,28,45]],
 [[74,0,26,57],[0,0,74,100],null,[74,57,26,43]],
 [[75,0,25,100],[25,0,50,70],[25,70,50,30],[0,0,25,100]],
 [[75,0,25,50],[0,0,75,100],null,null,[75,50,25,50]],
 [null,[0,0,100,100]]
]
const modes=[t('کلاس','Classroom'),t('ارائه','Presentation'),t('گفت‌وگو','Discussion'),t('همکاری','Collaboration'),t('تمرکز','Focus')]
const node=(tag,cls,text)=>{
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text!=null)n.textContent=text
 return n
}
function button(label,run){
 const el=node('button','',label)
 el.type='button'
 el.onclick=run
 return el
}
function workspace(page,store,conf){
 // Limit the visible row only. The toolbox routes remaining enabled actions to More.
 store.dispatch({type:'SET_MAIN_TOOLBAR_BUTTONS_THRESHOLDS',mainToolbarButtonsThresholds:[
  {width:480,order:['microphone','camera','desktop','raisehand']},
  {width:360,order:['microphone','camera','desktop']},
  {width:0,order:['microphone','camera']}
 ]})
 const cacheKey='meet.workspace.2.'+id
 let prefs={}
 try{prefs=JSON.parse(localStorage.getItem(cacheKey))||{}}catch{}
 prefs.light??=localStorage.theme==='light'
 const blocked=k=>k===3&&(cfg.disableChat||!allowed('chat'))||k===0&&(cfg.participantsPane?.enabled===false||!allowed('participants-pane'))
 const root=node('div','meet-room'),head=node('div','meet-head'),desk=node('div','meet-desk')
 root.dir=en?'ltr':'rtl'
 const brand=node('strong','','Meet'),title=node('b','',ticket.name||t('کلاس','Room'))
 const picker=node('select'),menu=node('div','meet-menu')
 picker.setAttribute('aria-label',t('چیدمان','Layout'))
 modes.forEach((m,i)=>picker.add(new Option(m,i)))
 picker.value=String(prefs.mode??0)
 if(picker.selectedIndex<0)picker.selectedIndex=0
 menu.hidden=true
 const more=button('•••',()=>menu.hidden=!menu.hidden)
 more.title=t('پنل‌ها و چیدمان','Panels and layout')
 head.append(brand,title,picker,more,menu)
 root.append(head,desk)
 let boxes=[],z=5,mobile=false,savedKey='',activeMobile=1
 const save=()=>{if(!mobile)prefs[savedKey]=boxes;prefs.mode=picker.selectedIndex;try{localStorage.setItem(cacheKey,JSON.stringify(prefs))}catch{}}
 const panels=names.map((name,k)=>{
 const a=node('section','meet-panel'),h=node('div','meet-h'),body=node('div','meet-body')
 h.append(node('span','','⠿'),node('b','',name))
 a.append(h,body);desk.append(a)
 const front=()=>{if(z>=120){panels.slice().sort((a,b)=>a.style.zIndex-b.style.zIndex).forEach((p,i)=>p.style.zIndex=2+i*2);z=12}a.style.zIndex=z+=2;if(k===1)fit()}
 a.onpointerdown=front
 if(k!==1){
 const close=button('×',()=>{if(mobile){activeMobile=1;render();return}
 boxes[k]=null;place(k);save()})
 close.title=t('بستن پنل','Close panel')
 h.append(close)
 }
 if(k===0||k===3){
 const actions=button('•••',()=>store.dispatch({type:k===0?'PARTICIPANTS_PANE_OPEN':'OPEN_CHAT'}))
 actions.title=k===0?t('مدیریت افراد','Manage people'):t('گفت‌وگو و نظرسنجی','Chat and polls')
 h.insertBefore(actions,h.lastChild)
 }
 if(k===1){
 const focus=button('⛶',()=>{picker.selectedIndex=picker.selectedIndex===4?0:4;render()})
 focus.title=t('تغییر نمای ارائه','Toggle focus')
 h.append(focus)
 }
 if(!blocked(k))menu.append(button(name,()=>{
 menu.hidden=true
 if(mobile){activeMobile=k;render();return}
 boxes[k]??=[5,6,44,56];place(k);front();save()
 }))
 const heading=a.firstChild
heading.title=en?'Drag to move. Hold Alt to disable snapping.':'برای جابه‌جایی بکشید؛ برای حرکت آزاد Alt را نگه دارید'
for(const dir of ['','n','s','e','w','nw','ne','sw','se']){
 const handle=dir?document.createElement('div'):heading
 if(dir){
  handle.className='edge '+dir+(dir.length===2?' corner':'')
  a.append(handle)
 }
 handle.onpointerdown=e=>{
  if(mobile||!e.isPrimary||e.button!==0||e.target.closest('button'))return
  e.preventDefault();front()
  handle.setPointerCapture(e.pointerId)
  const frame=desk.getBoundingClientRect(), rect=a.getBoundingClientRect()
  const W=frame.width,H=frame.height
  const start=[rect.left-frame.left,rect.top-frame.top,rect.right-frame.left,rect.bottom-frame.top]
  const targets=[[0,W],[0,H]]
  panels.forEach((p,i)=>{
   if(i===k||p.hidden||!boxes[i])return
   const r=p.getBoundingClientRect()
   targets[0].push(r.left-frame.left,r.right-frame.left)
   targets[1].push(r.top-frame.top,r.bottom-frame.top)
  })
  const guides=['x','y'].map(axis=>{
   const g=document.createElement('div')
   g.className='guide '+axis;g.hidden=true;desk.append(g);return g
  })
  document.body.classList.add('adjusting')
  a.classList.add('moving')
  const initial=boxes[k].slice()
  function axis(i,delta,low,high,min,limit,free){
   const l=start[i],r=start[i+2],g=guides[i]
   g.hidden=true
   if(dir&&!dir.includes(low)&&!dir.includes(high))return [l,r]
   const moveLow=!dir||dir.includes(low),moveHigh=!dir||dir.includes(high)
   const floor=moveLow?-l:l+min-r,ceil=moveHigh?limit-r:r-min-l
   let shift=Math.max(floor,Math.min(ceil,delta)),distance=12,line
   if(!free)for(const target of targets[i]){
    for(const edge of (!dir?[l,r]:[moveLow?l:r])){
     const candidate=target-edge,d=Math.abs(candidate-delta)
     if(candidate>=floor&&candidate<=ceil&&d<distance){
      distance=d;shift=candidate;line=target
     }
    }
   }
   if(line!==undefined&&line>0&&line<limit){
    g.style[i?'top':'left']=line+'px';g.hidden=false
   }
   return [l+(moveLow?shift:0),r+(moveHigh?shift:0)]
  }
  handle.onpointermove=f=>{
   const [l,r]=axis(0,f.pageX-e.pageX,'w','e',Math.min(215,W),W,f.altKey)
   const [t,b]=axis(1,f.pageY-e.pageY,'n','s',125,H,f.altKey)
   boxes[k]=[100*l/W,100*t/H,100*(r-l)/W,100*(b-t)/H]
   place(k)
  }
  handle.onpointercancel=()=>{boxes[k]=initial;place(k)}
  handle.onlostpointercapture=()=>{
   handle.onpointermove=handle.onpointercancel=handle.onlostpointercapture=null
   guides.forEach(g=>g.remove())
   a.classList.remove('moving');document.body.classList.remove('adjusting');save()
  }
 }
}

 return a
 })
 const [people,stage,cameras,chat,notes]=panels.map(p=>p.children[1])
 const note=node('textarea')
 note.placeholder=t('یادداشت فقط روی این دستگاه…','Notes on this device…')
 try{note.value=localStorage.getItem(cacheKey+'.note')||''}catch{}
 note.oninput=()=>{try{localStorage.setItem(cacheKey+'.note',note.value)}catch{}}
 notes.append(note)
 const stream=node('div','meet-messages'),composer=node('form','meet-composer'),field=node('input')
 field.placeholder=t('پیام به همه…','Message everyone…')
 field.maxLength=2000;field.required=true
 const send=node('button','',t('ارسال','Send'))
 composer.append(field,send);chat.append(stream,composer)
 for(const target of [composer,note])target.onkeydown=target.onkeyup=e=>e.stopPropagation()
 composer.onsubmit=e=>{
 e.preventDefault()
 const state=store.getState(),c=state['features/chat']
 if(!field.value.trim())return
 if(!c||c.privateMessageRecipient||c.isLobbyChatActive||c.groupChatWithPermissions||state['features/dynamic-branding']?.groupChatRequiresPermission||state['features/base/config']?.disableChat){
 store.dispatch({type:'OPEN_CHAT'});return
 }
 store.dispatch({type:'SEND_MESSAGE',message:field.value.trim(),ignorePrivacy:false})
 field.value=''
 }
 const reset=button(t('بازنشانی چیدمان','Reset layout'),()=>{delete prefs[savedKey];menu.hidden=true;render()})
 const theme=button(t('تغییر تم','Switch theme'),()=>{prefs.light=!prefs.light;page.classList.toggle('meet-light',!!prefs.light);save();menu.hidden=true})
 menu.append(reset,theme)
 const outside=e=>{if(!head.contains(e.target))menu.hidden=true}
 document.addEventListener('pointerdown',outside)
 function place(k){
 const b=boxes[k],p=panels[k]
 p.hidden=!b||blocked(k)
 if(b)for(const [i,key] of ['left','top','width','height'].entries())p.style[key]=b[i]+'%'
 if(k===1)fit()
 }
 function fit(){
 const space=page.querySelector('#videospace')
 if(!space||!root.isConnected)return
 const b=stage.getBoundingClientRect(),p=page.getBoundingClientRect()
 if(!p.width||!p.height)return
 const ratio=Math.min(b.width/p.width,b.height/p.height)
 const x=b.left-p.left+(b.width-p.width*ratio)/2,y=b.top-p.top+(b.height-p.height*ratio)/2
 page.style.setProperty('--meet-transform','translate('+x+'px,'+y+'px) scale('+ratio+')')
 page.style.setProperty('--meet-layer',String(Number(panels[1].style.zIndex||2)+1))
 }
 function render(){
 mobile=page.clientWidth<790
 root.classList.toggle('compact',mobile)
 savedKey='layout-'+picker.selectedIndex
 boxes=mobile?names.map((_,k)=>k===activeMobile?[0,0,100,100]:null):structuredClone(prefs[savedKey]||presets[picker.selectedIndex])
 panels.forEach((p,k)=>{p.style.zIndex=k===1?'2':'4';place(k)})
 if(!mobile)save()
 fit()
 }
 picker.onchange=()=>{activeMobile=1;render()}
 page.append(root);page.classList.add('meet-live');page.classList.toggle('meet-light',!!prefs.light)
 render()
 const observer=new ResizeObserver(()=>{if(mobile!==(page.clientWidth<790))render();else fit()})
 observer.observe(page);observer.observe(stage)
 let prevMessages,prevRoster='',tiles=new Map()
 function refresh(state){
 const participants=state['features/base/participants']||{}
 const all=[participants.local,...(participants.remote?.values?.()||[])].filter(p=>p&&!p.fakeParticipant)
 const tracks=state['features/base/tracks']||[]
 const who=p=>p.name||p.displayName||p.userContext?.name||(p.local?t('شما','You'):t('شرکت‌کننده','Participant'))
 const role=p=>p.role==='moderator'?0:(p.local?ticket.role:p.userContext?.classRole)==='presenter'?1:2
 const roster=JSON.stringify(all.map(p=>[p.id,who(p),role(p),p.raisedHandTimestamp,!!p.dominantSpeaker]))
 if(roster!==prevRoster){
 prevRoster=roster;people.replaceChildren()
 ;[t('میزبان','Hosts'),t('ارائه‌دهنده','Presenters'),t('شرکت‌کننده','Participants')].forEach((label,index)=>{
 const list=all.filter(p=>role(p)===index)
 if(!list.length)return
 people.append(node('small','',label+' · '+number(list.length)))
 for(const p of list){
 const row=node('div','meet-user')
 row.append(node('i','',Array.from(who(p))[0]),node('bdi','',who(p)))
 if(p.local)row.append(node('small','',t('شما','You')))
 if(p.raisedHandTimestamp)row.append(node('small','',t('دست بالا','Hand raised')))
 row.classList.toggle('speaking',!!p.dominantSpeaker);people.append(row)
 }
 })
 }
 const messages=state['features/chat']?.messages
 if(messages&&messages!==prevMessages&&!blocked(3)){
 prevMessages=messages
 const follow=stream.scrollHeight-stream.scrollTop-stream.clientHeight<45
 stream.replaceChildren()
 for(const m of messages.filter(m=>!m.privateMessage&&!m.lobbyChat&&!m.sentToVisitor&&!m.isDeleted&&!m.isModerated&&!m.isReaction&&typeof m.message==='string').slice(-150)){
 const row=node('div')
 row.append(node('bdi','',m.displayName||who(all.find(p=>p.id===m.participantId)||{})),document.createTextNode('  '+m.message))
 stream.append(row)
 }
 if(follow)stream.scrollTop=stream.scrollHeight
 }
 const current=new Set()
 for(const p of all){
 if(p.local&&cfg.disableSelfView)continue
 current.add(p.id)
 let entry=tiles.get(p.id)
 if(!entry){
 const tile=node('div','meet-tile'),v=node('video'),caption=node('bdi'),initial=node('i')
 v.autoplay=true;v.muted=true;v.playsInline=true
 tile.append(v,initial,caption);cameras.append(tile)
 entry={v,caption,initial,tile};tiles.set(p.id,entry)
 }
 const {v,caption,initial,tile}=entry
 const track=tracks.find(tr=>tr.mediaType==='video'&&tr.videoType!=='desktop'&&(tr.participantId===p.id||p.local&&tr.local)&&!tr.muted)
 const source=track?.jitsiTrack?.getOriginalStream?.()||track?.getOriginalStream?.()
 if(v.srcObject!==(source||null)){v.srcObject=source||null;if(source)v.play().catch(()=>{})}
 v.hidden=!source;initial.hidden=!!source
 if(caption.textContent!==who(p)){caption.textContent=who(p);initial.textContent=Array.from(who(p))[0]}
 tile.classList.toggle('speaking',!!p.dominantSpeaker)
 }
 for(const [key,item] of tiles)if(!current.has(key)){item.v.srcObject=null;item.tile.remove();tiles.delete(key)}
 }
 return {refresh,destroy(){
 observer.disconnect();document.removeEventListener('pointerdown',outside)
 for(const {v} of tiles.values())v.srcObject=null
 root.remove();page.classList.remove('meet-live','meet-light')
 }}
}
let mounted,previous,unsubscribe,frame
function sync(){
 const store=window.APP?.store
 if(!store?.getState)return
 if(!unsubscribe)unsubscribe=store.subscribe(()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;sync()})})
 const state=store.getState(),conf=state['features/base/conference']?.conference
 const page=document.getElementById('videoconference_page')
 if(previous&&previous!==conf){
 mounted?.destroy();mounted=null
 if(!conf&&state['features/base/conference']?.leaving){sessionStorage.removeItem('meet.class.'+id)}
 previous=null
 }
 if(!page||!conf||!page.querySelector('#videospace'))return
 if(!page.querySelector('.meet-room')){
 mounted?.destroy()
 mounted=workspace(page,store,conf)
 previous=conf
 }
 page.classList.add('meet-live')
 mounted?.refresh(state)
}
window.addEventListener('load',sync)
window.setInterval(sync,1200)
})()
