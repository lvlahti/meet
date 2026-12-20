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
// Earlier builds stored a role label in both the JWT and the persisted display name.
function clean(value){
 const name=String(value||'').trim()
 return name.replace(/^(?:guest|مهمان|میهمان)\s*[·•|]\s*/iu,'')
  .replace(/\s*[·•|]\s*(?:guest|مهمان|میهمان)$/iu,'')
  .replace(/\s+\((?:guest|مهمان|میهمان)\)$/iu,'').trim()||name
}
let nameEdited=false,seeded=false,preSeeded=false
document.addEventListener('input',e=>{
 if(e.target.id==='premeeting-name-input')nameEdited=true
},true)
function seedDisplayName(store,state,pre){
 const settings=state['features/base/settings']
 if(!settings||nameEdited||seeded&&(!pre||preSeeded))return
 seeded=true
 if(pre)preSeeded=true
 const displayName=clean(ticket.displayName||settings.displayName)
 if(displayName&&displayName!==settings.displayName){
 store.dispatch({type:'SETTINGS_UPDATED',settings:{displayName}})
 }
}
// Invoke the original device action, keeping the main mute button untouched.
function openOptions(e){
 if(e.type==='keydown'&&!(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'))return
 const group=e.target.closest?.('.settings-button-container')
 if(!group||!group.closest('#new-toolbox,.premeeting-screen'))return
 const trigger=group.querySelector('.settings-button-small-icon:not(.settings-button-small-icon--disabled) [role="button"],#audio-settings-button,#video-settings-button')
 if(!trigger||trigger.closest('.settings-button-small-icon--disabled'))return
 e.preventDefault();e.stopPropagation()
 trigger.click()
}
document.addEventListener('contextmenu',openOptions,true)
document.addEventListener('keydown',openOptions,true)
const allowed=k=>!cfg.toolbarButtons||cfg.toolbarButtons.includes(k)
const number=n=>n.toLocaleString(en?'en':'fa')
const names=[t('کاربران','Users'),t('اسناد و ارائه','Documents'),t('دوربین‌ها','Cameras'),t('گفت‌وگو','Chat'),t('یادداشت شخصی','Personal notes'),t('اتاق‌های گروهی','Breakout rooms')]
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
 const blocked=k=>k===5&&(cfg.participantsPane?.enabled===false||!allowed('participants-pane'))||k===3&&(cfg.disableChat||!allowed('chat'))||k===0&&(cfg.participantsPane?.enabled===false||!allowed('participants-pane'))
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
 const endLabel=t('پایان جلسه برای همه','End meeting for everyone')
 function mayEnd(){
 const state=store.getState()
 return ticket.role==='host'&&state['features/base/participants']?.local?.role==='moderator'
 &&state['features/base/conference']?.conference===conf&&!conf.getBreakoutRooms?.()?.isBreakoutRoom?.()&&conf.isEndConferenceSupported?.()
 }
 const end=button('',async()=>{
 if(!mayEnd()||!confirm(t('جلسه برای همهٔ کاربران پایان پیدا کند؟','End this meeting for everyone?'))||!mayEnd())return
 end.disabled=true
 try{await conf.end()}catch{alert(t('پایان جلسه انجام نشد','Could not end meeting'))}finally{end.disabled=false}
 })
 end.className='meet-end';end.title=endLabel;end.setAttribute('aria-label',endLabel);end.hidden=true
 head.append(end,brand,title,picker,more,menu)
 // The conferencing UI mounts menus directly on body, outside the toolbar.
 let anchor
 function remember(e){
 if(e.target.closest('.meet-dropdown'))return
 anchor=e.target.closest('#new-toolbox [role=button],#new-toolbox button,#new-toolbox .toolbox-button-wth-dialog,#new-toolbox .toolbox-icon')
 if(!anchor&&e.target.closest('#new-toolbox'))anchor=e.target
 if(anchor?.closest('.settings-button-small-icon'))anchor=anchor.closest('.settings-button-container')||anchor
 }
 function alignPanel(el){
 const target=el.meetTrigger
 if(!target?.isConnected)return
 const r=target.getBoundingClientRect()
 const top=Math.ceil(Math.max(r.bottom,page.getBoundingClientRect().top+(mobile?54:62)))+3
 const width=el.querySelector('.popover-content')?.getBoundingClientRect().width||el.offsetWidth
 el.style.setProperty('--drop-y',top+'px')
 el.style.setProperty('--drop-x',Math.max(6,Math.min(innerWidth-width-8,r.left+r.width/2-width/2))+'px')
 }
 const menuResize=new ResizeObserver(entries=>entries.forEach(x=>alignPanel(x.target)))
 const portals=new MutationObserver(changes=>{
 for(const change of changes){
 for(const el of change.removedNodes)if(el.meetTrigger)menuResize.unobserve(el)
 for(const el of change.addedNodes){
 if(!el.querySelector?.('.popover-content')||!anchor?.isConnected)continue
 el.meetTrigger=anchor;el.classList.add('meet-dropdown');alignPanel(el);menuResize.observe(el)
 }
 }
 })
 const triggers=['pointerdown','keydown','click','pointerover']
 for(const event of triggers)document.addEventListener(event,remember,true)
 portals.observe(document.body,{childList:true})
 root.append(head,desk)
 let boxes=[],z=5,mobile=false,savedKey='',activeMobile=1
 const save=()=>{if(!mobile)prefs[savedKey]=boxes;prefs.mode=picker.selectedIndex;try{localStorage.setItem(cacheKey,JSON.stringify(prefs))}catch{}}
 const panels=names.map((name,k)=>{
 const a=node('section','meet-panel'),h=node('div','meet-h'),body=node('div','meet-body')
 h.append(node('span','','⠿'),node('b','',name))
 a.append(h,body);desk.append(a)
 const front=()=>{if(z>=120){panels.slice().sort((a,b)=>a.style.zIndex-b.style.zIndex).forEach((p,i)=>p.style.zIndex=2+i*2);z=12}a.style.zIndex=z+=2;if(k===1)fit();if(k===5)dockGroups()}
 a.onpointerdown=front
 if(k!==1){
 const close=button('×',()=>{if(k===5)store.dispatch({type:'PARTICIPANTS_PANE_CLOSE'});if(mobile){activeMobile=1;render();return}
 boxes[k]=null;place(k);save()})
 close.title=t('بستن پنل','Close panel')
 h.append(close)
 }
 if(k===0||k===3){
 const actions=button('•••',()=>{
 if(k===0)return openGroups()
 store.dispatch({type:'SET_FOCUSED_TAB',tabId:'polls-tab'})
 store.dispatch({type:'OPEN_CHAT',tabId:'polls-tab'})
 })
 actions.title=k===0?t('اتاق‌های گروهی و مدیریت کاربران','Breakout rooms and user management'):t('گفت‌وگو و نظرسنجی','Chat and polls')
 h.insertBefore(actions,h.lastChild)
 }
 if(k===1){
 const focus=button('⛶',()=>{picker.selectedIndex=picker.selectedIndex===4?0:4;render()})
 focus.title=t('تغییر نمای ارائه','Toggle focus')
 h.append(focus)
 }
 if(!blocked(k))menu.append(button(name,()=>{
 menu.hidden=true
 if(k===5)return openGroups()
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
 const [people,stage,cameras,chat,notes,groups]=panels.map(p=>p.children[1])
 const presenting=['host','presenter'].includes(ticket.role)
 const docBar=node('div','meet-docbar'),docMenu=node('div','meet-docmenu'),file=node('input')
 const screen=node('video','meet-share'),empty=node('span','meet-empty',t('هنوز محتوایی به اشتراک گذاشته نشده','No content shared'))
 screen.autoplay=true;screen.muted=true;screen.playsInline=true
 docMenu.hidden=true;file.type='file';file.hidden=true
 const docName=node('bdi'),pageNum=node('bdi'),info=node('span','meet-progress')
 const back=button('‹',()=>control({page:currentFile.page-1})),forward=button('›',()=>control({page:currentFile.page+1}))
 back.title=t('صفحهٔ قبل','Previous page');forward.title=t('صفحهٔ بعد','Next page')
 const stopFile=button(t('توقف','Stop'),()=>rpc('stop',{key:currentFile.key}).then(poll).catch(report))
 docBar.append(docName,back,pageNum,forward,stopFile)
 docBar.hidden=true;screen.hidden=true;info.hidden=true
 stage.classList.add('meet-stage')
 stage.append(empty,screen,docBar,docMenu,file,info)
 const docButton=button('•••',()=>docMenu.hidden=!docMenu.hidden)
 docButton.title=t('افزودن محتوا','Add content')
 if(presenting)panels[1].firstChild.insertBefore(docButton,panels[1].firstChild.lastChild)
 let currentFile,media,objectURL,screenStream,loading=false,busy=false,disposed=false,lastKey='',revision=0
 function report(error){
 info.hidden=false;info.textContent=error.message||t('خطا در نمایش محتوا','Could not display content')
 }
 async function rpc(action,args={},headers={}){
 const res=await fetch('/info',{method:'POST',headers:{'X-Meet-Action':action,'X-Meet-Access':ticket.access,...headers},
 body:args instanceof Blob?args:JSON.stringify(args)})
 if(!res.ok)throw Error(res.status===403?t('دسترسی ارائه پایان یافته یا مجاز نیست','Presentation access expired or denied'):res.status===422?t('تبدیل سند ممکن نشد. فایل بدون رمز تا ۲۰۰ صفحه انتخاب کنید.','Choose an unprotected file up to 200 pages'):t('نمایش محتوا ممکن نشد','Content unavailable'))
 return action==='view'?res.blob():res.json()
 }
 function release(){
 if(media){media.onplay=media.onpause=media.onseeked=null;media.remove();media.removeAttribute('src');media.load?.();media=null}
 if(objectURL)URL.revokeObjectURL(objectURL)
 objectURL=null;lastKey=''
 }
 function control(data){
 if(!currentFile?.mine)return
 revision++
 rpc('control',{key:currentFile.key,...data}).then(poll).catch(report)
 }
 function updateStage(){
 screen.hidden=!screenStream
 empty.hidden=!!screenStream||!!media
 docBar.hidden=!!screenStream||!currentFile
 if(media)media.hidden=!!screenStream
 }
 async function poll(){
 if(loading||disposed||!ticket.access)return
 loading=true
 const before=revision
 try{
 const doc=await rpc('status')
 if(disposed||before!==revision)return
 currentFile=doc
 if(!doc){release();updateStage();return}
 const key=doc.key+':'+doc.page
 if(key!==lastKey){
 const blob=await rpc('view',{key:doc.key})
 if(disposed||before!==revision)return
 release()
 media=node(doc.type.startsWith('image')?'img':doc.type.startsWith('video')?'video':'audio','meet-file')
 objectURL=URL.createObjectURL(blob)
 media.onerror=()=>report(new Error(t('مرورگر این فرمت را پشتیبانی نمی‌کند','Unsupported file format')))
 if(media.tagName!=='IMG'){
 media.controls=true;media.playsInline=true
 if(doc.mine)media.onplay=media.onpause=media.onseeked=()=>control({time:media.currentTime,playing:!media.paused})
 }
 media.src=objectURL;stage.insertBefore(media,docBar);lastKey=key
 if(!busy)info.hidden=true
 }
 docName.textContent=doc.name
 pageNum.textContent=number(doc.page)+' / '+number(doc.pages)
 pageNum.hidden=doc.pages<2
 forward.hidden=back.hidden=!doc.mine||doc.pages<2
 back.disabled=doc.page<=1;forward.disabled=doc.page>=doc.pages
 stopFile.hidden=!doc.mine&&ticket.role!=='host'
 if(!doc.mine&&media.readyState>=1){
 if(Math.abs(media.currentTime-doc.time)>2)media.currentTime=doc.time
 if(doc.playing&&media.paused)media.play().catch(()=>{})
 if(!doc.playing&&!media.paused)media.pause()
 }
 updateStage()
 }catch(e){if(currentFile)report(e)}
 finally{loading=false}
 }
 const timer=ticket.access?setInterval(poll,2000):null
 poll()
 const share=button(t('اشتراک صفحه','Share screen'),()=>{
 docMenu.hidden=true
 const target=[...page.querySelectorAll('#new-toolbox [aria-label]')].find(b=>/share.*screen|screen.*shar|اشتراک.*صفحه|صفحه.*اشتراک|توقف.*اشتراک/i.test(b.getAttribute('aria-label')))
 if(target)target.click()
 else report(new Error(t('از آیکون اشتراک صفحه در نوار بالا استفاده کنید','Use Share screen in the toolbar')))
 })
 if(allowed('desktop'))docMenu.append(share)
 for(const [label,accept] of [
 [t('سند و اسلاید','Documents and slides'),'.pdf,.doc,.docx,.ppt,.pptx,.pps,.ppsx,.xls,.xlsx,.odt,.odp,.ods,.txt,.csv,.rtf'],
 [t('تصویر','Image'),'.jpg,.jpeg,.png,.webp,.gif'],
 [t('ویدیو','Video'),'.mp4,.webm,.m4v,.mov'],
 [t('صدا','Audio'),'.mp3,.m4a,.wav,.ogg']]){
 docMenu.append(button(label,()=>{docMenu.hidden=true;file.accept=accept;file.value='';file.click()}))
 }
 file.onchange=async()=>{
 const source=file.files[0]
 if(!source||busy)return
 if(source.size>100*1024**2)return report(new Error(t('حداکثر حجم فایل ۱۰۰ مگابایت است','Maximum size is 100 MB')))
 busy=true;info.hidden=false;info.textContent=t('در حال بارگذاری…','Uploading…')
 try{
 const {key}=await rpc('start',{name:source.name,size:source.size})
 const headers={'X-Meet-File':key}
 for(let n=0;n<source.size&&!disposed;){
 const reply=await rpc('chunk',source.slice(n,n+720*1024),{...headers,'X-Meet-Offset':String(n)})
 n=reply.n;info.textContent=number(Math.round(100*n/source.size))+'%'
 }
 info.textContent=t('در حال آماده‌سازی…','Preparing…')
 while(!disposed&&(await rpc('finish',{},headers)).wait)await new Promise(r=>setTimeout(r,1000))
 info.hidden=true;await poll()
 }catch(e){report(e)}finally{busy=false}
 }
 function refreshContent(state,tracks){
 const desktop=tracks.find(tr=>tr.mediaType==='video'&&(tr.videoType||tr.jitsiTrack?.getVideoType?.())==='desktop'&&!tr.muted)
 const source=desktop?.jitsiTrack?.getOriginalStream?.()||null
 if(source!==screenStream){screenStream=source;screen.srcObject=source;updateStage()}
 const special=state['features/whiteboard']?.isOpen||state['features/etherpad']?.editing||!!state['features/shared-video']?.videoUrl
 page.classList.toggle('meet-special',!!special)
 }
 function closeContent(){
 disposed=true;clearInterval(timer);release();screen.srcObject=null;page.classList.remove('meet-special')
 if(currentFile?.mine)rpc('stop',{key:currentFile.key}).catch(()=>{})
 }
 function openGroups(){
 if(blocked(5))return
 if(mobile){activeMobile=5;render()}
 else{boxes[5]??=[22,5,44,88];place(5);panels[5].style.zIndex=z+=2}
 store.dispatch({type:'PARTICIPANTS_PANE_OPEN'})
 }
 let hadGroups=false
 function dockGroups(){
 const pane=document.getElementById('participants-pane')
 if(!pane||!root.isConnected)return
 const b=groups.getBoundingClientRect()
 Object.assign(pane.style,{position:'fixed',inset:'auto',left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',zIndex:panels[5].style.zIndex,visibility:panels[5].hidden?'hidden':'visible'})
 }
 function updateGroups(){
 const pane=document.getElementById('participants-pane')
 if(pane&&!hadGroups&&panels[5].hidden&&!blocked(5))openGroups()
 if(!pane&&hadGroups){boxes[5]=null;panels[5].hidden=true;if(mobile&&activeMobile===5){activeMobile=1;render()}}
 hadGroups=!!pane
 if(pane)dockGroups()
 }
 const note=node('textarea')
 note.placeholder=t('یادداشت فقط روی این دستگاه…','Notes on this device…')
 try{note.value=localStorage.getItem(cacheKey+'.note')||''}catch{}
 note.oninput=()=>{try{localStorage.setItem(cacheKey+'.note',note.value)}catch{}}
 notes.append(note)
 const who=p=>clean(p.name||p.displayName||p.userContext?.name||(p.local?ticket.displayName:''))||t('شرکت‌کننده','Participant')
 const role=p=>{
 const r=p.local?ticket.role:p.userContext?.classRole
 return r==='host'||!r&&p.role==='moderator'?0:r==='presenter'?1:2
 }
 const avatar=(el,p)=>{el.className='meet-avatar'+(role(p)===0?' host':'');el.setAttribute('aria-hidden','true');return el}
 const tabs=node('div','meet-tabs'),threads=node('select'),colors=node('select')
 const publicTab=button(t('عمومی','Public'),()=>switchTo(''))
 const privateTab=button('',()=>switchTo(nextUnread||lastThread||'*'))
 const palette=['#8ab4f8','#f28b82','#fdd663','#81c995','#c58af9','#ffb4df']
 colors.setAttribute('aria-label',t('رنگ پیام من','My message color'))
 colors.title=colors.getAttribute('aria-label')
 palette.forEach((color,i)=>{
 const option=new Option(t(['آبی','قرمز','زرد','سبز','بنفش','صورتی'][i],['Blue','Red','Yellow','Green','Purple','Pink'][i]),color)
 option.style.color=color;option.style.background='#202124';colors.add(option)
 })
 colors.value=palette.includes(prefs.color)?prefs.color:palette[0]
 function publishColor(){
 colors.style.backgroundColor=colors.value
 try{conf.setLocalParticipantProperty?.('meetChatColor',colors.value)}catch{}
 }
 publishColor()
 colors.onchange=()=>{prefs.color=colors.value;save();publishColor();paint(true)}
 threads.setAttribute('aria-label',t('مخاطب خصوصی','Private recipient'))
 threads.onchange=()=>switchTo(threads.value)
 const stream=node('div','meet-messages'),composer=node('form','meet-composer'),field=node('input')
 field.maxLength=2000;field.required=true
 const send=node('button','',t('ارسال','Send'))
 tabs.append(publicTab,privateTab,colors)
 composer.append(field,send);chat.append(tabs,threads,stream,composer)
 for(const target of [composer,note,threads,colors])target.onkeydown=target.onkeyup=e=>e.stopPropagation()
 let thread='',lastThread='',nextUnread='',signature='',prevMessages,roster=[],menuTarget
 const drafts=new Map(),seen=new WeakSet(),known=new Map()
 const context=node('div','meet-context')
 context.hidden=true
 context.append(button(t('گفت‌وگوی خصوصی','Private chat'),()=>{context.hidden=true;showChat(menuTarget)}))
 root.append(context)
 function canSend(state,p){
 const c=state['features/chat'],settings=state['features/base/config']||cfg
 if(!c||blocked(3)||settings.disableChat||c.isLobbyChatActive)return false
 if(!p)return !c.groupChatWithPermissions&&!state['features/dynamic-branding']?.groupChatRequiresPermission
 const rule=(settings.remoteVideoMenu||cfg.remoteVideoMenu)?.disablePrivateChat
 if(p.local||p.fakeParticipant||c.privateChatWithPermissions)return false
 if(rule==='allow-moderator-chat')return p.role==='moderator'||state['features/base/participants'].local?.role==='moderator'
 if(rule==='disable-visitor-chat')return !p.isVisitor&&!state['features/visitors']?.iAmVisitor
 return !rule
 }
 function showChat(target){
 if(blocked(3))return
 if(mobile){activeMobile=3;render()}
 else{boxes[3]??=[58,32,42,68];place(3);panels[3].style.zIndex=z+=2}
 switchTo(target);field.focus()
 }
 function switchTo(target){
 drafts.set(thread,field.value);thread=target
 if(thread)lastThread=thread
 field.value=drafts.get(thread)||''
 paint(true);stream.scrollTop=stream.scrollHeight
 }
 function openMenu(e,p,row){
 if(!canSend(store.getState(),p))return
 e.preventDefault();menuTarget=p.id;context.hidden=false
 const rect=page.getBoundingClientRect(),r=row.getBoundingClientRect()
 context.style.left=Math.max(0,Math.min((e.clientX||r.left)-rect.left,rect.width-context.offsetWidth))+'px'
 context.style.top=Math.max(0,Math.min((e.clientY||r.bottom)-rect.top,rect.height-context.offsetHeight))+'px'
 }
 composer.onsubmit=e=>{
 e.preventDefault()
 const state=store.getState(),message=field.value.trim()
 const peer=thread?state['features/base/participants'].remote.get(thread):undefined
 if(!message||thread&&!peer||!canSend(state,peer))return
 // SEND_MESSAGE reads the current recipient synchronously. Never fall back to a public send.
 store.dispatch({type:'SET_PRIVATE_MESSAGE_RECIPIENT',participant:peer})
 try{
 const latest=store.getState(),c=latest['features/chat']
 if((c.privateMessageRecipient?.id||'')!==thread||!canSend(latest,peer)||thread&&latest['features/base/participants'].remote.get(thread)!==peer)return
 store.dispatch({type:'SEND_MESSAGE',message,ignorePrivacy:false})
 field.value='';drafts.delete(thread)
 }finally{store.dispatch({type:'SET_PRIVATE_MESSAGE_RECIPIENT',participant:undefined})}
 }
 function paint(force=false){
 if(blocked(3))return
 const state=store.getState(),c=state['features/chat']
 if(!c)return
 const local=state['features/base/participants'].local?.id
 const peers=new Map(roster.filter(p=>!p.local).map(p=>[p.id,p]))
 const enabled=thread?peers.has(thread)&&canSend(state,peers.get(thread)):canSend(state)
 const key=[prevRoster,thread,enabled,panels[3].hidden,document.hidden,!!c.isOpen].join('|')
 if(!force&&signature===key&&prevMessages===c.messages)return
 signature=key;prevMessages=c.messages
 const follow=stream.scrollHeight-stream.scrollTop-stream.clientHeight<45
 const messages=[],unread=new Map(),choices=new Map()
 for(const p of peers.values())if(canSend(state,p))choices.set(p.id,who(p))
 for(const m of c.messages||[]){
 if(m.lobbyChat||m.sentToVisitor||m.isDeleted||m.isModerated||m.isReaction||typeof m.message!=='string')continue
 const own=m.participantId===local
 const target=m.privateMessage?(own?m.recipientId:m.participantId):''
 if(m.privateMessage&&(!target||!own&&m.recipientId&&m.recipientId!==local))continue
 if(target){
 if(!choices.has(target))choices.set(target,known.get(target)||clean(own?m.recipient:m.displayName)||t('کاربر','User'))
 if(!own&&target===thread&&!panels[3].hidden&&!document.hidden&&!c.isOpen)seen.add(m)
 if(!own&&!seen.has(m))unread.set(target,(unread.get(target)||0)+1)
 }
 if(target===thread)messages.push(m)
 }
 nextUnread=unread.keys().next().value
 const count=[...unread.values()].reduce((a,b)=>a+b,0)
 privateTab.textContent=t('خصوصی','Private')+(count?' · '+number(count):'')
 panels[3].firstChild.children[1].textContent=names[3]+(count?' · '+number(count):'')
 publicTab.setAttribute('aria-pressed',!thread);privateTab.setAttribute('aria-pressed',!!thread)
 threads.hidden=!thread
 if(thread){
 threads.replaceChildren(new Option(t('انتخاب مخاطب','Select recipient'),'*'))
 for(const [id,name] of [...choices].sort(([a],[b])=>(unread.get(b)||0)-(unread.get(a)||0))){
 threads.add(new Option(name+(unread.has(id)?' · '+number(unread.get(id)):'')+(!peers.has(id)?t(' (خارج شده)',' (left)'):''),id))
 }
 threads.value=thread
 }
 field.disabled=send.disabled=!enabled
 field.placeholder=!enabled?t('ارسال در دسترس نیست','Sending unavailable'):thread?t('پیام خصوصی به ','Private message to ')+choices.get(thread):t('پیام به همه…','Message everyone…')
 stream.replaceChildren()
 if(thread==='*')stream.append(node('small','',count?t('از فهرست بالا پیام‌های خوانده‌نشده را باز کنید','Choose an unread conversation above'):t('پیام خصوصی خوانده‌نشده ندارید','No unread private messages')))
 for(const m of messages.slice(-150)){
 const row=node('div','meet-message'),own=m.participantId===local
 const color=own?colors.value:conf.getParticipantById?.(m.participantId)?.getProperty?.('meetChatColor')
 row.style.setProperty('--sender',palette.includes(color)?color:palette[0])
 row.append(node('bdi','',known.get(m.participantId)||clean(m.displayName)),node('div','',m.message))
 stream.append(row)
 }
 if(follow)stream.scrollTop=stream.scrollHeight
 }

 const reset=button(t('بازنشانی چیدمان','Reset layout'),()=>{delete prefs[savedKey];menu.hidden=true;render()})
 const theme=button(t('تغییر تم','Switch theme'),()=>{prefs.light=!prefs.light;page.classList.toggle('meet-light',!!prefs.light);save();menu.hidden=true})
 menu.append(reset,theme)
 const outside=e=>{if(!docMenu.contains(e.target)&&e.target!==docButton)docMenu.hidden=true;if(!head.contains(e.target))menu.hidden=true;if(!context.contains(e.target))context.hidden=true}
 document.addEventListener('pointerdown',outside)
 function place(k){
 const b=boxes[k],p=panels[k]
 p.hidden=!b||blocked(k)
 if(b)for(const [i,key] of ['left','top','width','height'].entries())p.style[key]=b[i]+'%'
 if(k===1)fit();if(k===5)dockGroups();if(k===3&&store.getState()['features/chat']?.isOpen)dock()
 }
 function dock(){
 const panel=document.getElementById('sideToolbarContainer')
 if(!panel||panels[3].hidden)return
 const b=chat.getBoundingClientRect()
 Object.assign(panel.style,{position:'fixed',left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',zIndex:140})
 }
 function fit(){
 dockGroups()
 document.querySelectorAll('.meet-dropdown').forEach(alignPanel)
 if(store.getState()['features/chat']?.isOpen)dock()
 page.style.setProperty('--controls-start',(en?head.clientWidth-picker.offsetLeft:picker.offsetLeft+picker.offsetWidth)+10+'px')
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
 if(!mobile){
 if(!document.getElementById('participants-pane'))boxes[5]=null
 else boxes[5]??=[22,5,44,88]
 }
 panels.forEach((p,k)=>{p.style.zIndex=k===1?'2':'4';place(k)})
 if(!mobile)save()
 fit()
 }
 picker.onchange=()=>{activeMobile=1;render()}
 page.append(root);page.classList.add('meet-live');page.classList.toggle('meet-light',!!prefs.light)
 render()
 const observer=new ResizeObserver(()=>{if(mobile!==(page.clientWidth<790))render();else fit()})
 observer.observe(page);observer.observe(stage);observer.observe(picker);observer.observe(chat);observer.observe(groups)
 let prevRoster='',tiles=new Map()
 function refresh(state){
 end.hidden=!mayEnd()
 const participants=state['features/base/participants']||{}
 const all=[participants.local,...(participants.remote?.values?.()||[])].filter(p=>p&&!p.fakeParticipant)
 const byId=new Map(all.map(p=>[p.id,p]))
 const active=byId.get(state['features/large-video']?.participantId)
 page.querySelector('#dominantSpeakerAvatarContainer')?.classList.toggle('meet-host',!!active&&role(active)===0)
 for(const icon of page.querySelectorAll('.avatar-container')){
 const tile=icon.closest('[id^="participant_"],[id^="localVideoContainer"]')
 const user=tile?.id.startsWith('localVideoContainer')?participants.local:byId.get(tile?.id.split('_')[1])
 icon.classList.toggle('meet-host',!!user&&role(user)===0)
 }
 const tracks=state['features/base/tracks']||[]
 updateGroups();refreshContent(state,tracks)
 roster=all
 for(const p of all)known.set(p.id,who(p))
 const hash=JSON.stringify(all.map(p=>[p.id,who(p),role(p),p.raisedHandTimestamp,!!p.dominantSpeaker,canSend(state,p),conf.getParticipantById?.(p.id)?.getProperty?.('meetChatColor')]))
 if(hash!==prevRoster){
 prevRoster=hash;people.replaceChildren()
 ;[t('میزبان','Hosts'),t('ارائه‌دهنده','Presenters'),t('شرکت‌کننده','Participants')].forEach((label,index)=>{
 const list=all.filter(p=>role(p)===index)
 if(!list.length)return
 people.append(node('small','',label+' · '+number(list.length)))
 for(const p of list){
 const row=node('div','meet-user')
 row.append(avatar(node('i'),p),node('bdi','',who(p)))
 if(!p.local&&canSend(state,p)){
 row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-haspopup','true')
 row.oncontextmenu=row.onclick=e=>openMenu(e,p,row)
 row.onkeydown=e=>{if(['Enter',' ','ContextMenu'].includes(e.key))openMenu(e,p,row)}
 }
 if(p.raisedHandTimestamp)row.append(node('small','',t('دست بالا','Hand raised')))
 row.classList.toggle('speaking',!!p.dominantSpeaker);people.append(row)
 }
 })
 }
 const c=state['features/chat']
 if(c?.isOpen&&!c.isLobbyChatActive&&!blocked(3)){
 if(c.privateMessageRecipient||!c.focusedTab||c.focusedTab==='chat-tab'){
 store.dispatch({type:'CLOSE_CHAT'})
 showChat(c.privateMessageRecipient?.id||'')
 }else{
 if(panels[3].hidden)showChat(thread)
 dock()
 }
 }
 paint()
 const current=new Set()
 for(const p of all){
 if(p.local&&cfg.disableSelfView)continue
 const track=tracks.find(tr=>tr.mediaType==='video'&&(tr.videoType||tr.jitsiTrack?.getVideoType?.())!=='desktop'&&(tr.participantId===p.id||p.local&&tr.local)&&!tr.muted&&!tr.jitsiTrack?.isMuted?.())
 const source=track?.jitsiTrack?.getOriginalStream?.()||track?.getOriginalStream?.()
 if(!source?.getVideoTracks().some(x=>x.readyState==='live'&&x.enabled&&!x.muted))continue
 current.add(p.id)
 let entry=tiles.get(p.id)
 if(!entry){
 const tile=node('div','meet-tile'),v=node('video'),caption=node('bdi')
 v.autoplay=true;v.muted=true;v.playsInline=true
 tile.append(v,caption);cameras.append(tile)
 entry={v,caption,tile};tiles.set(p.id,entry)
 }
 const {v,caption,tile}=entry
 if(v.srcObject!==source){v.srcObject=source;v.play().catch(()=>{})}
 if(caption.textContent!==who(p))caption.textContent=who(p)
 tile.classList.toggle('speaking',!!p.dominantSpeaker)
 }
 for(const [key,item] of tiles)if(!current.has(key)){item.v.srcObject=null;item.tile.remove();tiles.delete(key)}
 }
 return {refresh,destroy(){
 closeContent();portals.disconnect();menuResize.disconnect()
 for(const event of triggers)document.removeEventListener(event,remember,true)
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
 const pre=document.querySelector('.premeeting-screen:has([data-testid="prejoin.screen"])')
 seedDisplayName(store,state,pre)
 if(pre){
 pre.dir=en?'ltr':'rtl'
 pre.dataset.light=String(localStorage.theme==='light')
 const input=pre.querySelector('#premeeting-name-input')
 if(input)input.dir='auto'
 const join=pre.querySelector('[data-testid="prejoin.joinMeeting"]')
 if(join)join.setAttribute('aria-label',t('ورود به کلاس','Join class'))
 const title=pre.querySelector('h1')
 if(title){title.dataset.meetTitle=ticket.name||'Meet';title.setAttribute('aria-label',ticket.name||'Meet')}
 }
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
document.addEventListener('DOMContentLoaded',sync)
window.addEventListener('load',sync)
window.setInterval(sync,1200)
})()
