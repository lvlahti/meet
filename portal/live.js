/* Live classroom. Announcements reuse the active Jitsi microphone with explicit host consent. */
(() => {
'use strict'
const id=location.pathname.slice(1).replace(/\/$/,'')
if(!/^[a-f0-9]{48}$/.test(id))return
const ticket=JSON.parse(sessionStorage.getItem('meet.class.'+id)||'null')
if(!ticket?.jwt||ticket.expires<=Date.now())return
document.documentElement.classList.add('meet-session')
const cfg=window.config
let en=ticket.lang==='en'
const lexicon=new Map()
function t(fa,english){
 if(typeof fa==='string'&&typeof english==='string'){
 lexicon.set(fa,[fa,english]);lexicon.set(english,[fa,english])
 }
 return en?english:fa
}
const translated=value=>lexicon.get(value)?.[Number(en)]??value
let initializedLanguage=false
function nativeLanguage(store,lang){
 const i18n=window.meetTranslator
 cfg.defaultLanguage=lang
 if(i18n){
 if(i18n.language!==lang)i18n.changeLanguage(lang)
 store.dispatch({type:'SETTINGS_UPDATED',settings:{userSelectedLanguage:lang}})
 }else if(document.documentElement.lang!==lang){
 const config=store.getState()['features/base/config']
 if(!config)return
 store.dispatch({type:'SETTINGS_UPDATED',settings:{userSelectedLanguage:undefined}})
 store.dispatch({type:'SET_CONFIG',config:{...config,defaultLanguage:lang}})
 }
}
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
const names=[t('کاربران','Users'),t('اسناد','Documents'),t('دوربین‌ها','Cameras'),t('گفت‌وگو','Chat'),t('یادداشت','Notes'),t('اتاق‌های گروهی','Breakout rooms'),t('اشتراک صفحه','Screen share'),t('وایت‌برد','Whiteboard'),t('نظرسنجی','Polls'),t('دوربین میزبان','Host camera')]
const presets=[
 [[72,0,28,60],null,[0,0,72,100],[72,60,28,40]],
 [[74,0,26,57],[0,0,74,100],null,[74,57,26,43]],
 [[75,0,25,100],[25,0,50,70],[25,70,50,30],[0,0,25,100]],
 [[75,0,25,50],[0,0,75,100],null,null,[75,50,25,50]],
 [null,[0,0,100,100]]
]
const modes=[t('پیش‌فرض','Default'),t('ارائه','Presentation'),t('گفت‌وگو','Discussion'),t('همکاری','Collaboration'),t('تمرکز','Focus')]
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
 // Both entry points previously opened different polls. Keep one launcher for the
 // native choices panel and the written response tab. Preserve every other action.
 const originalButtons=store.getState()['features/toolbox']?.toolbarButtons
 const mergedButtons=Array.isArray(originalButtons)&&originalButtons.includes('polls')&&!cfg.disablePolls
  ?originalButtons.filter(key=>key!=='polls'):null
 if(mergedButtons)store.dispatch({type:'SET_TOOLBAR_BUTTONS',toolbarButtons:mergedButtons})
 // Limit the visible row only. The toolbox routes remaining enabled actions to More.
 store.dispatch({type:'SET_MAIN_TOOLBAR_BUTTONS_THRESHOLDS',mainToolbarButtonsThresholds:[
  {width:480,order:['microphone','camera','desktop','raisehand']},
  {width:360,order:['microphone','camera','desktop']},
  {width:0,order:['microphone','camera','desktop']}
 ]})
 const groupApi=conf.getBreakoutRooms?.()
 const conferenceName=conf.getName?.()||''
 const joinedGroup=groupApi?.isBreakoutRoom?.()||Object.values(store.getState()['features/breakout-rooms']?.rooms||{}).some(r=>r.id===conferenceName&&!r.isMainRoom)
 const scope=joinedGroup?conferenceName:''
 const cacheKey='meet.workspace.2.'+id+(scope?'.'+scope:'')
 let prefs={}
 try{prefs=JSON.parse(localStorage.getItem(cacheKey))||{}}catch{}
 prefs.light??=localStorage.theme==='light'
 const blocked=k=>k===8&&cfg.disablePolls||k===5&&(cfg.participantsPane?.enabled===false||!allowed('participants-pane'))||k===3&&(cfg.disableChat||!allowed('chat'))||k===0&&(cfg.participantsPane?.enabled===false||!allowed('participants-pane'))
 const root=node('div','meet-room'),head=node('div','meet-head'),desk=node('div','meet-desk')
 root.dir=en?'ltr':'rtl'
 const title=node('b','',ticket.name||t('اتاق','Room'))
 const picker=node('select'),menu=node('div','meet-menu')
 picker.setAttribute('aria-label',t('چیدمان','Layout'))
 modes.forEach((m,i)=>picker.add(new Option(m,i)))
 picker.value=String(prefs.mode??0)
 if(picker.selectedIndex<0)picker.selectedIndex=0
 menu.hidden=true
 const more=button('•••',()=>{
 if(more.hidden)return
 reactionList.hidden=soundMenu.hidden=classMenu.hidden=deviceMenu.hidden=true
 menu.hidden=!menu.hidden
 menu.style.left=Math.max(4,Math.min(head.clientWidth-menu.offsetWidth-4,more.offsetLeft-8))+'px'
 for(const item of menu.querySelectorAll('[data-panel]'))item.setAttribute('aria-pressed',String(item.dataset.panel==='5'?groupMode&&!panels[0].hidden:!panels[Number(item.dataset.panel)].hidden))
 })
 more.title=t('اضافه کردن محتوا','Add content')
 more.setAttribute('aria-label',more.title)
 menu.append(node('strong','meet-menu-label',more.title))
 const advanced=button(t('ابزارها و تنظیمات جلسه','Meeting tools and settings')+'  ‹',()=>{
 menu.hidden=true
 // Wait until the click that closed the first menu has finished bubbling.
 requestAnimationFrame(()=>{
 if(!root.isConnected)return
 anchor=more
 store.dispatch({type:'SET_TOOLBOX_VISIBLE',visible:true})
 store.dispatch({type:'SET_OVERFLOW_MENU_VISIBLE',visible:true})
 store.dispatch({type:'SET_TOOLBAR_HOVERED',hovered:true})
 })
 })
 function overflowTrigger(){
 const candidates=[...page.querySelectorAll('#new-toolbox .context-menu .toolbox-button')].filter(x=>!x.querySelector('.hangup-menu-button'))
 const trigger=candidates.find(x=>/more actions|more options|اقدامات بیش|گزینه‌های بیش/i.test(x.getAttribute('aria-label')||''))||candidates.find(x=>x.hasAttribute('aria-expanded'))
 if(trigger){
 trigger.closest('.context-menu').classList.add('meet-overflow-trigger')
 trigger.tabIndex=-1
 }
 return trigger
 }
 advanced.className='meet-advanced'
 let endLabel=t('پایان جلسه برای همه','End meeting for everyone')
 function mayEnd(){
 const state=store.getState()
 return ticket.role==='host'&&state['features/base/participants']?.local?.role==='moderator'
 &&state['features/base/conference']?.conference===conf&&!conf.getBreakoutRooms?.()?.isBreakoutRoom?.()&&conf.isEndConferenceSupported?.()
 }
 const end=button('',()=>endDialog())
 end.className='meet-end';end.title=endLabel;end.setAttribute('aria-label',endLabel);end.hidden=true
 head.append(end,title,picker,more,menu)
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
 const top=Math.ceil(Math.max(r.bottom,page.getBoundingClientRect().top+head.offsetHeight))+3
 const width=el.querySelector('.popover-content')?.getBoundingClientRect().width||el.offsetWidth
 el.style.setProperty('--drop-y',top+'px')
 el.style.setProperty('--drop-x',Math.max(6,Math.min(innerWidth-width-8,r.left+r.width/2-width/2))+'px')
 }
 const menuResize=new ResizeObserver(entries=>entries.forEach(x=>alignPanel(x.target)))
 const portals=new MutationObserver(changes=>{
 for(const change of changes){
 for(const el of change.removedNodes)if(el.meetTrigger)menuResize.unobserve(el)
 for(const el of change.addedNodes){
 if(!el.querySelector?.('.popover-content'))continue
 if(el.querySelector('#overflow-context-menu')||store.getState()['features/toolbox']?.overflowMenuVisible){anchor=more;el.classList.add('meet-tools-popup')}
 if(anchor?.closest('#new-toolbox'))anchor=more
 if(!anchor?.isConnected)continue
 el.meetTrigger=anchor;el.classList.add('meet-dropdown');alignPanel(el);menuResize.observe(el)
 }
 }
 })
 const triggers=['pointerdown','keydown','click','pointerover']
 for(const event of triggers)document.addEventListener(event,remember,true)
 portals.observe(document.body,{childList:true})
 root.append(head,desk)
 function rotated(){return window.matchMedia('(orientation: portrait) and (max-width: 1024px)').matches}
 function bounds(el){
 const b=el.getBoundingClientRect()
 if(!rotated())return b
 return {left:b.top,top:innerWidth-b.right,right:b.bottom,bottom:innerWidth-b.left,width:b.height,height:b.width}
 }
 function pointer(e){return rotated()?[e.clientY,innerWidth-e.clientX]:[e.clientX,e.clientY]}
 let host=ticket.role==='host'
 const editable=()=>host||!!scope
 root.classList.toggle('meet-viewer',!editable())
 picker.disabled=!host
 let zoom=-1,sharedLayout,layoutTimer,layoutPending,posting=false,layoutReceived=false
 function maximize(k){
 zoom=k
 page.classList.toggle('meet-max',k!==-1)
 panels.forEach((p,i)=>{
 p.classList.toggle('meet-zoom',i===k)
 const b=p.querySelector('.meet-zoom-button')
 b.textContent=k===i?'↙':'⛶'
 b.title=k===i?t('بازگشت به اتاق','Restore'):t('تمام‌صفحه برای من','Full screen for me')
 b.setAttribute('aria-label',b.title+' '+names[i])
 place(i)
 })
 fit()
 }
 function escapeZoom(e){
 if(zoom>=0&&e.key==='Escape'){e.preventDefault();e.stopPropagation();maximize(-1)}
 }
 document.addEventListener('keydown',escapeZoom,true)
 function publishLayout(){
 if(!editable()||!ticket.access||disposed||!layoutReceived)return
 layoutPending={mode:picker.selectedIndex,boxes:names.map((_,k)=>k===5?null:boxes[k]?.slice()||null),order:panels.map(p=>Number(p.style.zIndex)||2)}
 clearTimeout(layoutTimer);layoutTimer=setTimeout(sendLayout,120)
 }
 async function sendLayout(){
 if(posting||disposed||!layoutPending)return
 const value=layoutPending;layoutPending=null;posting=true
 try{const {rev}=await rpc('layout',value);sharedLayout={...value,rev}}
 catch{notice(t('چیدمان ارسال نشد','Layout could not be shared'))}
 finally{posting=false;if(layoutPending)sendLayout()}
 }
 function ensureLayout(mode,title){
 while(picker.options.length<=mode)picker.add(new Option('',picker.options.length))
 if(mode>=5&&title)picker.options[mode].textContent=title
 }
 function receiveLayout(layout){

 if(!layoutReceived){layoutReceived=true;if(!layout&&editable())publishLayout()}
 if(!layout||posting||layoutPending||layout.rev<=(sharedLayout?.rev||0)||desk.querySelector('.moving'))return
 sharedLayout=layout
 ensureLayout(layout.mode,layout.title)
 picker.selectedIndex=layout.mode;savedKey='layout-'+layout.mode
 boxes=structuredClone(layout.boxes);z=Math.max(5,...layout.order)
 panels.forEach((p,k)=>{p.style.zIndex=layout.order[k]??2;place(k)})
 fit()
 }
 let boxes=[],z=5,savedKey=''
 const save=()=>{if(editable())prefs[savedKey]=boxes;prefs.mode=picker.selectedIndex;try{localStorage.setItem(cacheKey,JSON.stringify(prefs))}catch{}}
 let nativeSlot=7,previousSpecial=false
 const temporaryPanels=new Map()
 function clearTemporary(k){
 if(temporaryPanels.delete(k))place(k)
 }
 const slots=()=>prefs['positions-'+savedKey]??={}
 function openPanel(k){
 if(blocked(k))return
 menu.hidden=true
 if(k===5)return openGroups()
 const defaults={9:[2,2,25,30],4:[12,12,42,46],0:[72,0,28,60],1:[0,0,68,74],3:[58,32,42,68],6:[6,7,64,75],7:[10,8,68,82],8:[20,12,35,70]}
 if(!editable()){
 // Media may arrive before the host's layout. Keep local zoom independent.
 if(!boxes[k]&&!temporaryPanels.has(k)){
 temporaryPanels.set(k,defaults[k]||[5,6,44,56])
 place(k)
 }
 return
 }
 boxes[k]??=slots()[k]||defaults[k]||[5,6,44,56]
 place(k);panels[k].onpointerdown();save();publishLayout()
 }
 function hidePanel(k){
 if(k===8)requestedPoll=false
 if((k===3||k===8)&&store.getState()['features/chat']?.isOpen)store.dispatch({type:'CLOSE_CHAT'})
 if(k===1&&media?.pause&&!media.paused)media.pause()
 if(k===1&&currentFile&&host)rpc('stop',{key:currentFile.key}).then(poll).catch(report)
 if(boxes[k])slots()[k]=boxes[k].slice()
 if(zoom===k)maximize(-1);boxes[k]=null;place(k);save();publishLayout()
 if(editable()&&panels.every(p=>p.hidden))menu.hidden=false
 }
 const panels=names.map((name,k)=>{
 const a=node('section','meet-panel'),h=node('div','meet-h'),body=node('div','meet-body')
 h.append(node('span','','⠿'),node('b','',name))
 a.append(h,body);desk.append(a)
 const front=()=>{if(z>=120){panels.slice().sort((a,b)=>a.style.zIndex-b.style.zIndex).forEach((p,i)=>p.style.zIndex=2+i*2);z=12}a.style.zIndex=z+=2;if(k===1||k===7)fit()}
 a.onpointerdown=e=>{if(editable()&&zoom<0&&!e?.target?.closest('button,input,select,textarea'))front()}
 const close=button('×',()=>hidePanel(k))
 close.title=t('بستن پنل','Close panel')
 close.setAttribute('aria-label',close.title+' '+name)
 if(k===0){
 const actions=button('•••',e=>accessMenu(e,null,e.currentTarget))
 actions.title=t('اتاق‌های گروهی و مدیریت کاربران','Breakout rooms and user management')
 h.append(actions)
 }
 const focus=button('⛶',()=>maximize(zoom===k?-1:k))
 focus.className='meet-zoom-button'
 focus.title=t('تمام‌صفحه برای من','Full screen for me')
 focus.setAttribute('aria-label',focus.title+' '+name)
 close.hidden=!editable()
 h.append(focus,close)
 if(!blocked(k)){
 const add=button(name,()=>{
 if(!editable()&&!canPresent(k))return
 openPanel(k)
 if(k===4&&!editable())rpc('note-open').catch(()=>notice(t('یادداشت باز نشد','Could not open notes')))
 if(k===1&&mine('documents'))pickFile()
 if(k===7)startBoard()
 if(k===8)openPolls()
 if(k===6&&!screenStream&&shareMode()==='ready')toggleScreenShare()
 })
 add.dataset.panel=String(k)
 menu.append(add)
 }
 const heading=a.firstChild
if(host)heading.title=en?'Drag to move. Hold Alt to disable snapping.':'برای جابه‌جایی بکشید؛ برای حرکت آزاد Alt را نگه دارید'
for(const dir of ['','n','s','e','w','nw','ne','sw','se']){
 const handle=dir?document.createElement('div'):heading
 if(dir){
  handle.className='edge '+dir+(dir.length===2?' corner':'')
  a.append(handle)
 }
 handle.onpointerdown=e=>{
  if(!editable()||zoom>=0||!e.isPrimary||e.button!==0||e.target.closest('button'))return
  e.preventDefault();front()
  handle.setPointerCapture(e.pointerId)
  const frame=bounds(desk), rect=bounds(a),origin=pointer(e)
  const W=frame.width,H=frame.height
  const start=[rect.left-frame.left,rect.top-frame.top,rect.right-frame.left,rect.bottom-frame.top]
  const targets=[[0,W],[0,H]]
  panels.forEach((p,i)=>{
   if(i===k||p.hidden||!boxes[i])return
   const r=bounds(p)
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
   const [l,r]=axis(0,pointer(f)[0]-origin[0],'w','e',Math.min(215,W),W,f.altKey)
   const [t,b]=axis(1,pointer(f)[1]-origin[1],'n','s',125,H,f.altKey)
   boxes[k]=[100*l/W,100*t/H,100*(r-l)/W,100*(b-t)/H]
   place(k)
  }
  handle.onpointercancel=()=>{boxes[k]=initial;place(k)}
  handle.onlostpointercapture=()=>{
   handle.onpointermove=handle.onpointercancel=handle.onlostpointercapture=null
   guides.forEach(g=>g.remove())
   a.classList.remove('moving');document.body.classList.remove('adjusting');save();publishLayout()
  }
 }
}

 return a
 })
 const [people,stage,cameras,chat,notes,groups,screenBox,boardBox]=panels.map(p=>p.children[1])
 let presenting=['host','presenter'].includes(ticket.role)
 const docBar=node('div','meet-docbar'),file=node('input')
 const screen=node('video','meet-share'),empty=node('span','meet-empty',t('هنوز محتوایی به اشتراک گذاشته نشده','No content shared'))
 screen.autoplay=true;screen.muted=true;screen.playsInline=true
 file.type='file';file.hidden=true
 const docName=node('bdi'),pageNum=node('bdi'),info=node('span','meet-progress')
 const pages=node('div','meet-pages'),paper=node('div','meet-paper')
 pages.hidden=true;pages.append(paper);stage.append(pages)
 let privatePage,scrollTimer,localScrollUntil=0,marksKey='',controls=Promise.resolve()
 const manages=doc=>!!doc&&(doc.mine||host)
 const browsing=doc=>doc?.free&&!manages(doc)
 const free=button('',()=>control({free:!currentFile.free,...position(),...playState()}))
 let scale=1,mode='fit',drawing=null,lastView='',dragView=null,skipPoint=false
 function playState(){
 if(!media||media.tagName==='IMG'||!media.readyState)return {}
 return {time:media.currentTime,playing:!media.paused,rate:media.playbackRate}
 }
 const toolbar=node('div','meet-doc-tools'),tools=node('select'),volume=node('input')
 for(const [value,label] of [['point',t('نشانگر','Pointer')],['text',t('متن','Text')],['pen',t('قلم','Pen')],['line',t('خط','Line')],['rect',t('مستطیل','Rectangle')],['ellipse',t('دایره','Ellipse')]])tools.add(new Option(label,value))
 tools.setAttribute('aria-label',t('ابزار رسم','Drawing tool'))
 tools.onchange=()=>paper.classList.toggle('drawing',tools.value!=='point')
 const undo=button('↶',()=>control({onPage:currentFile.page,undo:true}))
 undo.title=t('برگرداندن آخرین تغییر','Undo last annotation')
 const minus=button('−',()=>resizeDoc(scale/1.25)),plus=button('+',()=>resizeDoc(scale*1.25))
 const fitPage=button('100%',()=>resizeDoc(1)),widthMode=button('↔',()=>resizeDoc(1,'width'))
 const handTool=button('',()=>{
 const on=handTool.getAttribute('aria-pressed')!=='true'
 handTool.setAttribute('aria-pressed',String(on))
 paper.style.touchAction=on?'none':''
 if(on){tools.value='point';tools.onchange()}
 })
 handTool.title=t('جابه‌جایی با کشیدن','Drag to pan')
 handTool.setAttribute('aria-label',handTool.title)
 handTool.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 13V5a1.5 1.5 0 0 1 3 0v6V3a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v9a7 7 0 0 1-12 5l-5-7q0-3 3-2z"/></svg>'
 const enablePlay=button(t('پخش با ارائه‌دهنده','Play along'),()=>media?.play().catch(report))
 enablePlay.hidden=true
 minus.title=t('کوچک‌نمایی','Zoom out');plus.title=t('بزرگ‌نمایی','Zoom in')
 fitPage.title=t('جا دادن کل صفحه','Fit page');widthMode.title=t('اندازهٔ عرض پنل','Fit width')
 for(const b of [minus,plus,fitPage,widthMode,undo])b.setAttribute('aria-label',b.title)
 volume.type='range';volume.min=0;volume.max=100;volume.value=100
 volume.title=t('بلندی صدا','Volume');volume.setAttribute('aria-label',volume.title)
 volume.oninput=()=>{if(media){media.muted=false;media.volume=Number(volume.value)/100}}
 toolbar.append(minus,fitPage,plus,widthMode,handTool,tools,undo,volume,enablePlay)
 function resizeDoc(value,kind='fit'){
 if(!manages(currentFile)&&!browsing(currentFile))return
 mode=kind;scale=Math.max(.25,Math.min(5,value))
 if(manages(currentFile)){
 const view=kind==='width'?'width':scale
 lastView=view;control({view})
 }
 sizePaper()
 }
 function applyView(doc){
 const view=doc.view??1
 if(browsing(doc)||lastView===view)return
 lastView=view;mode=view==='width'?'width':'fit';scale=mode==='width'?1:view
 sizePaper()
 }
 function sizePaper(){
 if(!media||pages.hidden||!pages.clientWidth||!pages.clientHeight)return
 const audio=media.tagName==='AUDIO'
 const w=audio?pages.clientWidth:media.naturalWidth||media.videoWidth,h=audio?54:media.naturalHeight||media.videoHeight
 if(!w||!h)return
 const fitWidth=pages.clientWidth,base=Math.min(fitWidth,pages.clientHeight*w/h)
 if(mode==='width')scale=fitWidth/base
 const width=Math.max(audio?240:1,Math.floor(base*scale))
 paper.style.width=width+'px'
 paper.style.marginTop=Math.max(0,Math.floor((pages.clientHeight-(audio?54:width*h/w))/2))+'px'
 fitPage.textContent=number(Math.round(scale*100))+'%'
 minus.disabled=scale<=.25;plus.disabled=scale>=5
 if(scale<=1)pages.scrollLeft=0
 syncScroll()
 }
 function shapeNode(mark){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg')
 svg.setAttribute('viewBox','0 0 1 1');svg.setAttribute('preserveAspectRatio','none')
 const el=document.createElementNS(ns,mark.shape==='pen'?'polyline':mark.shape)
 const {x,y,points}=mark,[a,b]=points
 const attrs=mark.shape==='line'?{x1:x,y1:y,x2:a,y2:b}:mark.shape==='rect'?{x:Math.min(x,a),y:Math.min(y,b),width:Math.abs(a-x),height:Math.abs(b-y)}:mark.shape==='ellipse'?{cx:(x+a)/2,cy:(y+b)/2,rx:Math.abs(x-a)/2,ry:Math.abs(y-b)/2}:{points:[x,y,...points].join(' ')}
 for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
 el.setAttribute('vector-effect','non-scaling-stroke');svg.append(el);return svg
 }
 const coords=e=>{
 const r=bounds(paper),unit=n=>Math.round(Math.min(1,Math.max(0,n))*10000)/10000
 return [unit((pointer(e)[0]-r.left)/r.width),unit((pointer(e)[1]-r.top)/r.height)]
 }
 paper.onpointerdown=e=>{
 if(!manages(currentFile)||!currentFile.docs||!e.isPrimary||e.button!==0||['point','text'].includes(tools.value))return
 e.preventDefault();paper.setPointerCapture(e.pointerId)
 const [x,y]=coords(e)
 drawing={id:e.pointerId,page:currentFile.page,mark:{x,y,shape:tools.value,text:'',points:[]}}
 }
 paper.onpointermove=e=>{
 if(!drawing||drawing.id!==e.pointerId)return
 const {mark}=drawing
 if(mark.shape==='pen'){
 if(mark.points.length>=200)mark.points=mark.points.filter((_,i)=>i%4<2)
 mark.points.push(...coords(e))
 }else mark.points=coords(e)
 drawing.preview?.remove();drawing.preview=shapeNode(mark);drawing.preview.classList.add('draft');paper.append(drawing.preview)
 }
 paper.onpointerup=e=>{
 if(!drawing||drawing.id!==e.pointerId)return
 paper.onpointermove(e)
 const {page,mark}=drawing;drawing.preview.classList.remove('draft');drawing=null
 marksKey='';control({onPage:page,mark})
 }
 paper.onpointercancel=()=>{drawing?.preview?.remove();drawing=null}
 const clearMarks=button(t('پاک کردن','Clear'),()=>control({onPage:currentFile.page,clear:true}))
 const back=button('‹',()=>turn(-1)),forward=button('›',()=>turn(1))
 function turn(delta){
 const doc=currentFile
 if(!doc)return
 if(manages(doc))control({page:doc.page+delta})
 else if(browsing(doc)){privatePage=Math.max(1,Math.min(doc.pages,(privatePage||doc.page)+delta));revision++;poll()}
 }
 function syncScroll(){
 if(!currentFile||browsing(currentFile)||Date.now()<localScrollUntil||dragView)return
 const x=(currentFile.pan||0)*Math.max(0,pages.scrollWidth-pages.clientWidth)
 const y=(currentFile.scroll||0)*Math.max(0,pages.scrollHeight-pages.clientHeight)
 if(Math.abs(x-pages.scrollLeft)>1)pages.scrollLeft=x
 if(Math.abs(y-pages.scrollTop)>1)pages.scrollTop=y
 }
 function position(){
 return {pan:pages.scrollLeft/Math.max(1,pages.scrollWidth-pages.clientWidth),scroll:pages.scrollTop/Math.max(1,pages.scrollHeight-pages.clientHeight)}
 }
 pages.addEventListener('pointerdown',e=>{
 skipPoint=false
 if(!e.isPrimary||e.button!==0||handTool.hidden||handTool.getAttribute('aria-pressed')!=='true'||tools.value!=='point')return
 e.preventDefault();e.stopPropagation();pages.setPointerCapture(e.pointerId)
 dragView={id:e.pointerId,at:pointer(e),x:pages.scrollLeft,y:pages.scrollTop}
 skipPoint=true
 },true)
 pages.onpointermove=e=>{
 if(dragView?.id!==e.pointerId)return
 const [x,y]=pointer(e)
 pages.scrollLeft=dragView.x+dragView.at[0]-x;pages.scrollTop=dragView.y+dragView.at[1]-y
 }
 pages.onlostpointercapture=()=>{dragView=null}
 pages.onscroll=()=>{
 const doc=currentFile
 if(!doc||browsing(doc))return
 if(!manages(doc)){syncScroll();return}
 const pos=position()
 if(Math.abs(pos.scroll-(doc.scroll||0))<.001&&Math.abs(pos.pan-(doc.pan||0))<.001)return
 localScrollUntil=Date.now()+600;clearTimeout(scrollTimer)
 scrollTimer=setTimeout(()=>{if(currentFile?.key===doc.key&&currentFile.page===doc.page)control({onPage:doc.page,...pos})},100)
 }
 paper.onclick=e=>{
 if(skipPoint||!manages(currentFile)||!currentFile.docs)return
 if(!['point','text'].includes(tools.value))return
 const rect=bounds(paper)
 const text=tools.value==='text'?prompt(t('متن یادداشت','Annotation text')):''
 if(text===null)return
 control({onPage:currentFile.page,mark:{x:(pointer(e)[0]-rect.left)/rect.width,y:(pointer(e)[1]-rect.top)/rect.height,text:text.slice(0,160)}})
 }
 function drawMarks(doc){
 const id=JSON.stringify(doc.marks)
 if(id===marksKey)return
 marksKey=id
 paper.querySelectorAll('span,svg:not(.draft)').forEach(el=>el.remove())
 for(const mark of doc.marks||[]){
 if(mark.shape){paper.append(shapeNode(mark));continue}
 const el=node('span','',mark.text);el.dir='auto'
 el.style.left=mark.x*100+'%';el.style.top=mark.y*100+'%';paper.append(el)
 }
 }
 back.title=t('صفحهٔ قبل','Previous page');forward.title=t('صفحهٔ بعد','Next page')
 const stopFile=button(t('توقف','Stop'),()=>rpc('stop',{key:currentFile.key}).then(poll).catch(report))
 docBar.append(docName,back,pageNum,forward,toolbar,free,clearMarks,stopFile)
 docBar.hidden=true;screen.hidden=true;info.hidden=true
 stage.classList.add('meet-stage')
 stage.append(empty,docBar,file,info)
 screenBox.classList.add('meet-stage');boardBox.classList.add('meet-stage')
 const screenHint=node('span','meet-empty',t('هنوز صفحه‌ای به اشتراک گذاشته نشده','No screen is shared'))
 const boardHint=node('span','meet-empty')
 screenBox.append(screen,screenHint);boardBox.append(boardHint)
 function startBoard(){
 const state=store.getState(),wb=state['features/whiteboard'],config=state['features/base/config']?.whiteboard||cfg.whiteboard
 const moderator=state['features/base/participants']?.local?.role==='moderator'
 if(wb?.isOpen){fit();return}
 if(!allowed('whiteboard')||config?.enabled===false||!config?.collabServerBaseUrl||!conf.getMetadataHandler?.()?.isSupported?.()){
 boardHint.textContent=t('وایت‌برد برای این اتاق فعال نیست.','Whiteboard is unavailable in this room.');return
 }
 if(!moderator&&!wb?.collabDetails){
 if(mine('board'))rpc('board-request').catch(()=>notice(t('درخواست تخته ارسال نشد','Board request failed')))
 boardHint.textContent=t('منتظر شروع وایت‌برد توسط میزبان','Waiting for the host to start the board');return}
 boardHint.textContent=t('در حال باز کردن وایت‌برد…','Opening whiteboard…')
 store.dispatch({type:'SET_WHITEBOARD_OPEN',isOpen:true,userInitiated:moderator})
 }
 const launchBoard=button(t('باز کردن وایت‌برد','Open board'),startBoard)
 boardBox.append(launchBoard)
 // Jitsi 11509 keeps the Excalidraw imperative API in Whiteboard's useRef.
 // Inspect only the owning component chain, never the drawing data.
 function findBoardAPI(wrapper){
 const key=Object.keys(wrapper).find(k=>k.startsWith('__reactFiber$'))
 for(let owner=wrapper[key];owner;owner=owner.return){
 for(let hook=owner.memoizedState;hook;hook=hook.next){
 const api=hook.memoizedState?.current
 if(typeof api?.getAppState==='function'&&typeof api.updateScene==='function')return api
 }
 }
 }
 let boardAPI,boardWrapper,viewLocked=true,boardBusy=false,boardRoom='',lastBoard='',hostView,boardError=false
 const panLayer=node('div','meet-board-pan')
 const hands=new Map()
 const lockView=button('',()=>{if(host){viewLocked=!viewLocked;paintBoardTools();syncBoard()}})
 const zoomOut=button('−',()=>moveBoard(0,0,.8)),zoomIn=button('+',()=>moveBoard(0,0,1.25))
 zoomOut.title=t('کوچک‌نمایی','Zoom out');zoomIn.title=t('بزرگ‌نمایی','Zoom in')
 const boardTools=node('div','meet-board-tools')
 boardTools.append(lockView,zoomOut,zoomIn)
 panels[7].firstChild.children[1].after(boardTools)
 boardTools.hidden=true
 function paintBoardTools(){
 const label=boardError?t('خطای همگام‌سازی','Sync error'):viewLocked?t('دنبال کردن میزبان','Follow host'):t('نمای آزاد','Free view')
 if(lockView.textContent!==label)lockView.textContent=label
 lockView.disabled=!host
 lockView.title=host?(viewLocked?t('آزاد کردن نما','Unlock view'):t('قفل روی نمای من','Lock to my view')):label
 lockView.setAttribute('aria-pressed',String(viewLocked))
 zoomOut.hidden=zoomIn.hidden=!host&&viewLocked
 panLayer.hidden=host||mine('board')||viewLocked
 if(panLayer.hidden)hands.clear()
 }
 function readBoard(){
 const s=boardAPI.getAppState(),z=s.zoom.value
 return {room:boardRoom,locked:viewLocked,x:s.width/(2*z)-s.scrollX,y:s.height/(2*z)-s.scrollY,w:s.width/z,h:s.height/z}
 }
 function setBoard(x,y,z){
 const s=boardAPI.getAppState()
 z=Math.max(.1,Math.min(30,z))
 const scrollX=s.width/(2*z)-x,scrollY=s.height/(2*z)-y
 if(Math.abs(s.scrollX-scrollX)<.01&&Math.abs(s.scrollY-scrollY)<.01&&Math.abs(s.zoom.value-z)<.0001)return
 boardAPI.updateScene({appState:{scrollX,scrollY,zoom:{...s.zoom,value:z}}})
 }
 function moveBoard(dx,dy,factor){
 if(!boardAPI||!host&&viewLocked)return
 const {x,y}=readBoard(),z=boardAPI.getAppState().zoom.value
 setBoard(x-dx/z,y-dy/z,z*factor)
 }
 panLayer.onwheel=e=>{
 e.preventDefault();e.stopPropagation()
 moveBoard(0,0,e.deltaY>0?.88:1/.88)
 }
 panLayer.onpointerdown=e=>{
 panLayer.setPointerCapture(e.pointerId);hands.set(e.pointerId,pointer(e))
 }
 panLayer.onpointermove=e=>{
 if(!hands.has(e.pointerId))return
 const [x,y]=hands.get(e.pointerId),[u,v]=pointer(e)
 hands.set(e.pointerId,[u,v])
 if(hands.size===1)moveBoard(u-x,v-y,1)
 else if(hands.size===2){
 const [a,b]=[...hands].find(([id])=>id!==e.pointerId)[1]
 moveBoard((u-x)/2,(v-y)/2,Math.hypot(u-a,v-b)/Math.max(1,Math.hypot(x-a,y-b)))
 }
 }
 panLayer.onlostpointercapture=panLayer.onpointercancel=panLayer.onpointerup=e=>hands.delete(e.pointerId)
 async function syncBoard(){
 if(disposed||boardBusy||!page.classList.contains('meet-board'))return
 const wrapper=page.querySelector('.excalidraw-wrapper')
 if(!wrapper)return
 const room=store.getState()['features/whiteboard']?.collabDetails?.roomId||id
 if(wrapper!==boardWrapper||room!==boardRoom){
 boardWrapper=wrapper;boardRoom=room;boardAPI=null;hostView=null;lastBoard='';viewLocked=true;hands.clear()
 }
 boardTools.hidden=false
 boardBusy=true
 try{
 boardAPI??=findBoardAPI(wrapper)
 if(!boardAPI)throw Error('Whiteboard API not ready')
 const s=boardAPI.getAppState()
 if(!s.width||!s.height)return
 const readonly=!host&&!mine('board')
 if(readonly&&panLayer.parentNode!==wrapper.parentNode)wrapper.after(panLayer)
 if(host){
 const view=readBoard(),signature=JSON.stringify(view)
 if(signature!==lastBoard){
 await rpc('board-view',view)
 lastBoard=signature
 }
 }else{
 hostView=await rpc('board-view',{room})
 if(disposed||!wrapper.isConnected)return
 viewLocked=hostView?.locked??true
 if(hostView&&viewLocked){
 const current=boardAPI.getAppState()
 setBoard(hostView.x,hostView.y,Math.min(current.width/hostView.w,current.height/hostView.h))
 }
 }
 boardError=false
 }catch{boardError=true}
 finally{boardBusy=false;if(!disposed)paintBoardTools()}
 }
 const boardClock=setInterval(syncBoard,host?180:380)
 const docButton=button('•••',pickFile)
 docButton.title=t('افزودن محتوا','Add content')
 docButton.hidden=!presenting;panels[1].firstChild.insertBefore(docButton,panels[1].firstChild.lastChild)
 let currentFile,media,objectURL,screenStream,loading=false,busy=false,disposed=false,lastKey='',revision=0
 function report(error){
 info.hidden=false;info.textContent=error.message||t('خطا در نمایش محتوا','Could not display content')
 }
 async function rpc(action,args={},headers={}){
 const res=await fetch('/info',{method:'POST',headers:{'Content-Type':args instanceof Blob?'application/octet-stream':'application/json',...(scope?{'X-Meet-Group':scope}:{}),'X-Meet-Action':action,'X-Meet-Access':ticket.access,...headers},
 body:args instanceof Blob?args:JSON.stringify(args)})
 if(!res.ok)throw Object.assign(Error(res.status===507?t('فضای ذخیره‌سازی حساب کافی نیست.','Storage quota exceeded'):res.status===403?t('دسترسی ارائه پایان یافته یا مجاز نیست','Presentation access expired or denied'):res.status===422?t('تبدیل سند ممکن نشد. فایل بدون رمز تا ۲۰۰ صفحه انتخاب کنید.','Choose an unprotected file up to 200 pages'):t('نمایش محتوا ممکن نشد','Content unavailable')),{status:res.status})
 return action==='view'||action==='download'||action==='chat-export'?res.blob():res.json()
 }
 function release(){
 drawing=null;clearTimeout(scrollTimer);localScrollUntil=0;pages.hidden=true;paper.replaceChildren();marksKey=''
 if(media){media.onplay=media.onpause=media.onseeked=null;media.remove();media.removeAttribute('src');media.load?.();media=null}
 if(objectURL)URL.revokeObjectURL(objectURL)
 objectURL=null;lastKey=''
 }
 function control(data){
 if(!manages(currentFile))return
 const key=currentFile.key
 revision++
 controls=controls.then(()=>rpc('control',{key,...data})).then(()=>poll()).catch(report)
 }
 function updateStage(){
 screen.hidden=!screenStream
  screenHint.hidden=!!screenStream
 empty.hidden=!!media
 choose.hidden=!!media||!mine('documents')||busy
 docBar.hidden=!currentFile
 }
 async function poll(){
 if(loading||disposed||!ticket.access)return
 loading=true
 const before=revision
 try{
 const doc=await rpc('status')
 if(disposed||before!==revision)return
 if(!browsing(doc)||currentFile?.key!==doc.key)privatePage=null
 if(browsing(doc))privatePage??=doc.page
 if(doc&&doc.key!==currentFile?.key){scale=1;mode='fit';lastView='';tools.value='point';tools.onchange();enablePlay.hidden=true}
 const relock=currentFile?.free&&!doc?.free
 if(relock){lastView='';dragView=null;localScrollUntil=0}
 if(doc&&doc.key!==currentFile?.key&&!boxes[1])openPanel(1)
 if(!doc&&!(previousSpecial&&nativeSlot===1))clearTemporary(1)
 currentFile=doc
 if(!doc){release();updateStage();return}
 const shown=privatePage||doc.page
 const key=doc.key+':'+shown
 if(key!==lastKey){
 const blob=await rpc('view',{key:doc.key,page:shown})
 if(disposed||before!==revision)return
 release()
 media=node(doc.type.startsWith('image')?'img':doc.type.startsWith('video')?'video':'audio','meet-file')
 objectURL=URL.createObjectURL(blob)
 media.onerror=()=>report(new Error(t('مرورگر این فرمت را پشتیبانی نمی‌کند','Unsupported file format')))
 if(media.tagName!=='IMG'){
 media.controls=true;media.playsInline=true;media.volume=Number(volume.value)/100
 media.onvolumechange=()=>{if(media)volume.value=media.muted?0:media.volume*100}
 media.onplay=media.onpause=media.onseeked=media.onratechange=e=>{
 if(e.target!==media||!manages(currentFile)||!media.readyState)return
 const playback=playState()
 if(playback.playing===!!currentFile.playing&&playback.rate===(currentFile.rate||1)&&Math.abs(playback.time-(currentFile.time||0))<.35)return
 control(playback)
 }
 }
 pages.hidden=false;paper.append(media)
 paper.style.width='100%';paper.style.marginTop='0';pages.style.overflowY='auto'
 media.onload=media.onloadedmetadata=()=>{sizePaper();if(browsing(currentFile))pages.scrollTop=0;else syncScroll()}
 media.src=objectURL;lastKey=key
 if(!busy)info.hidden=true
 }
 docName.textContent=doc.name
 pageNum.textContent=number(shown)+' / '+number(doc.pages)
 pageNum.hidden=doc.pages<2
 forward.hidden=back.hidden=(!manages(doc)&&!browsing(doc))||doc.pages<2
 back.disabled=shown<=1;forward.disabled=shown>=doc.pages
 const locked=!manages(doc)&&!browsing(doc)
 widthMode.hidden=handTool.hidden=locked||media.tagName==='AUDIO'
 minus.hidden=fitPage.hidden=plus.hidden=locked||media.tagName==='AUDIO'
 pages.style.overflow=locked?'hidden':'auto'
 if(locked){handTool.setAttribute('aria-pressed','false');paper.style.touchAction=''}
 applyView(doc)
 volume.hidden=media.tagName==='IMG'
 free.hidden=false;free.disabled=!manages(doc)
 tools.hidden=undo.hidden=clearMarks.hidden=!doc.docs||!manages(doc)
 free.textContent=doc.free?t('نمای آزاد','Free view'):t('نمای هماهنگ','Synced view')
 free.title=doc.free?t('دنبال کردن ارائه‌دهنده','Follow presenter'):t('مرور آزاد','Allow free browsing')
 free.setAttribute('aria-pressed',String(!!doc.free))
 syncScroll()
 if(doc.docs){
 paper.style.cursor=!handTool.hidden&&handTool.getAttribute('aria-pressed')==='true'?'grab':manages(doc)?'crosshair':'default'
 drawMarks(shown===doc.page?doc:{marks:[]})
 }
 stopFile.hidden=!doc.mine&&ticket.role!=='host'
 if(media.tagName!=='IMG')media.controls=!locked
 if(!browsing(doc)&&media.readyState>=1&&!panels[1].hidden){
 if(media.playbackRate!==(doc.rate||1))media.playbackRate=doc.rate||1
 if(relock||Math.abs(media.currentTime-doc.time)>(doc.playing?1:.15))media.currentTime=Math.min(doc.time,media.duration||Infinity)
 enablePlay.hidden=true
 const player=media
 if(doc.playing&&media.paused&&!media.ended)media.play().catch(()=>{if(player===media&&currentFile?.playing)enablePlay.hidden=false})
 if(!doc.playing&&!media.paused)media.pause()
 }else enablePlay.hidden=true
 updateStage()
 }catch(e){if(currentFile)report(e)}
 finally{loading=false}
 }
 let pollPhase=0
 const timer=ticket.access?setInterval(()=>{if(currentFile||++pollPhase%3===0)poll()},650):null
 poll()
 const share=button(names[6],toggleScreenShare)
 share.className='meet-share-action'
 screenBox.append(share)
 screenHint.setAttribute('role','status')
 let sharingError='',shareTimeout,requestBusy=false
 let directTrack,capturing=false
 async function stopDirect(){
 const track=directTrack
 if(!track)return
 directTrack=null
 try{await conf.removeTrack(track)}finally{await track.dispose()}
 }
 async function captureDirect(){
 if(capturing||disposed||!mine('desktop'))return
 capturing=true
 try{
 const tracks=await window.JitsiMeetJS.createLocalTracks({devices:['desktop']})
 const video=tracks.find(x=>x.getType()==='video'&&x.getVideoType()==='desktop')
 for(const tr of tracks)if(tr!==video)await tr.dispose()
 if(!video)throw Error('No display track')
 if(disposed||!mine('desktop')){await video.dispose();return}
 directTrack=video
 video.getTrack()?.addEventListener('ended',()=>{if(directTrack===video)stopDirect().catch(()=>{})},{once:true})
 await conf.addTrack(video)
 }catch(e){
 await stopDirect().catch(()=>{})
 throw e
 }finally{capturing=false}
 }
 function desktopAction(){
 if(directTrack)return stopDirect
 const shortcuts=store.getState()['features/keyboard-shortcuts']?.shortcuts
 const shortcut=Array.from(shortcuts?.values?.()||[]).find(s=>s.helpDescription==='keyboardShortcuts.toggleScreensharing')?.handler
 if(screen.meetLocal)return shortcut||window.APP.conference?._untoggleScreenSharing
 if(!navigator.mediaDevices?.getDisplayMedia)return
 if(window.JitsiMeetJS?.createLocalTracks&&conf.addTrack&&conf.removeTrack&&(!shortcut||navigator.maxTouchPoints>0&&matchMedia('(pointer: coarse)').matches))return captureDirect
 return shortcut
 }
 function shareMode(){
 if(screenStream)return screen.meetLocal?'stop':'watch'
 if(wantedDesktop)return 'watch'
 if(!allowed('desktop'))return 'disabled'
 if(!mine('desktop'))return policy.members[policy.self]?.screenRequested?'pending':'request'
 const state=store.getState(),av=state['features/av-moderation']
 if(av?.desktopModerationEnabled&&!av.desktopUnmuteApproved&&state['features/base/participants']?.local?.role!=='moderator')return 'sync'
 return typeof desktopAction()==='function'?'ready':'missing'
 }
 function showShare(){
 const mode=shareMode()
 const hints={
 watch:sharePlaying()?'':
 nativeConstraints?.lastN===0||store.getState()['features/video-quality']?.preferredVideoQuality===0
 ?t('دریافت تصویر غیرفعال است. تنظیمات کیفیت را بررسی کنید.','Video reception is disabled. Check video quality settings.')
 :t('در حال دریافت تصویر اشتراک صفحه…','Receiving the shared screen…'),
 disabled:t('اشتراک صفحه در تنظیمات این اتاق غیرفعال است.','Screen sharing is disabled for this room.'),
 request:t('برای اشتراک صفحه به اجازهٔ میزبان نیاز دارید.','Ask the host for permission to share your screen.'),
 pending:t('درخواست ارسال شد. منتظر پاسخ میزبان باشید.','Request sent. Waiting for the host.'),
 sync:t('مجوز دارید. در انتظار تأیید سرویس جلسه هستید.','Permission granted. Waiting for the meeting service.'),
 missing:navigator.mediaDevices?.getDisplayMedia?t('ابزار اشتراک جلسه آماده نیست.','Sharing is unavailable in this session.'):t('مرورگر این دستگاه ضبط صفحه را پشتیبانی نمی‌کند. برای ارائه از اسناد یا مرورگر دسکتاپ استفاده کنید.','This browser cannot capture your screen. Share a document or use a desktop browser.'),
 ready:sharingError||t('یک پنجره، برگه یا کل صفحه را انتخاب کنید.','Choose a window, tab or screen.')
 }
 share.hidden=!['request','ready','stop'].includes(mode)
 share.disabled=requestBusy
 const hint=(mode==='watch'&&shareFailure&&!sharePlaying()?shareFailure:hints[mode])||''
 retryVideo.hidden=mode!=='watch'||!shareFailure||sharePlaying()
 if(screenHint.textContent!==hint)screenHint.textContent=hint
 screenHint.hidden=!hint
 const label=mode==='request'?t('درخواست دسترسی از میزبان','Ask host for permission'):mode==='stop'?t('توقف اشتراک','Stop sharing'):names[6]
 if(share.textContent!==label)share.textContent=label
 }
 async function toggleScreenShare(){
 const mode=shareMode()
 if(mode==='missing'){showShare();notice(screenHint.textContent);return}
 if(mode==='request'){
 if(requestBusy||rightsBusy){notice(t('کمی صبر کنید','Please wait'));return}
 requestBusy=rightsBusy=true;showShare()
 try{applyRights(await rpc('screen-request'))}
 catch{notice(t('درخواست ارسال نشد. دوباره تلاش کنید.','Request failed. Please retry.'))}
 finally{requestBusy=rightsBusy=false;showShare()}
 return
 }
 if(mode!=='ready'&&mode!=='stop'){showShare();return}
 const action=desktopAction()
 if(!action){notice(t('از نوار مرورگر اشتراک را متوقف کنید.','Stop sharing from your browser.'));return}
 clearTimeout(shareTimeout)
 sharingError=''
 try{
 const result=action()
 if(mode==='ready')shareTimeout=setTimeout(()=>{
 if(!screenStream&&!disposed){sharingError=t('اشتراک شروع نشد. انتخاب صفحه و مجوز مرورگر را بررسی کنید.','Sharing has not started. Check the browser picker and permissions.');showShare()}
 },12000)
 await result
 }catch(e){
 clearTimeout(shareTimeout)
 sharingError=e.name==='NotAllowedError'?t('انتخاب صفحه لغو شد یا اجازه داده نشد.','Screen selection cancelled or denied.'):t('مرورگر نتوانست اشتراک صفحه را شروع کند.','The browser could not start screen sharing.')
 showShare();notice(sharingError)
 }
 }
 file.accept='.pdf,.doc,.docx,.ppt,.pptx,.pps,.ppsx,.xls,.xlsx,.odt,.odp,.ods,.txt,.csv,.rtf,.jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.m4v,.mov,.mp3,.m4a,.wav,.ogg'
 async function pickFile(){
 if(!mine('documents')||busy)return
 const browse=()=>{file.value='';file.click()}
 if(scope)return browse()
 showDialog(t('اسناد اتاق','Room library'))
 const version=viewVersion
 body.append(action(t('بارگذاری از دستگاه','Upload from device'),()=>{modal.close();browse()}))
 body.append(node('small','',t('فایل‌ها در اتاق می‌مانند. توقف نمایش، فایل را حذف نمی‌کند.','Files stay in this room when sharing stops.')))
 try{
 const saved=await rpc('assets')
 if(!modal.open||version!==viewVersion)return
 for(const item of saved){
 const row=button('',async()=>{
 row.disabled=true
 try{
 await rpc('asset-open',{key:item.key})
 modal.close();if(!boxes[1])openPanel(1)
 await poll()
 }catch(e){notice(e.message)}finally{row.disabled=false}
 })
 row.className='meet-saved-file'
 row.append(node('bdi','',item.name),node('small','',t('نمایش','Present')))
 body.append(row)
 }
 }catch(e){if(version===viewVersion)body.append(node('p','',e.message))}
 }
 const choose=button(t('انتخاب فایل','Choose file'),pickFile)
 stage.insertBefore(choose,docBar)
 file.onchange=async()=>{
 const source=file.files[0]
 if(!source||busy)return
 if(!file.accept.split(',').includes('.'+source.name.split('.').pop().toLowerCase()))return report(Error(t('این نوع فایل پشتیبانی نمی‌شود','Unsupported file type')))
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
 // A remote source can be announced before the bridge forwards its first frame.
 // Preserve Jitsi's other receiver choices while the classroom shows that source.
 const originalConstraints=conf.setReceiverConstraints
 let boundVideo,shareFailure='',waitingSince=0,retries=0
 const retryVideo=button(t('دریافت دوبارهٔ تصویر','Retry video'),()=>{
 retries=0;waitingSince=Date.now();shareFailure=''
 recoverVideo()
 })
 retryVideo.hidden=true;screenBox.append(retryVideo)
 function sharePlaying(){
 return !!screenStream&&screen.readyState>=2&&screen.videoWidth>0&&!screen.paused&&
 screen.srcObject?.getVideoTracks?.().some(v=>v.readyState==='live'&&!v.muted&&v.enabled)
 }
 function recoverVideo(){
 if(disposed||screen.meetLocal)return
 if(wantedDesktop&&nativeConstraints&&conf.setReceiverConstraints===receiveVideo){
 try{receiveVideo(nativeConstraints)}catch{}
 }
 if(boundVideo?.readyState==='live'){
 screen.srcObject=new MediaStream([boundVideo])
 screen.play().catch(()=>{})
 }
 }
 function monitorShare(){
 if(disposed||screen.meetLocal||!(screenStream||wantedDesktop)||sharePlaying()){
 const restoreQuality=retries&&wantedDesktop&&nativeConstraints&&sharePlaying()
 waitingSince=0;retries=0;shareFailure=''
 if(restoreQuality)try{receiveVideo(nativeConstraints)}catch{}
 return
 }
 if(nativeConstraints?.lastN===0||store.getState()['features/video-quality']?.preferredVideoQuality===0)return
 waitingSince||=Date.now()
 const elapsed=Date.now()-waitingSince
 if(elapsed>3000+retries*4000&&retries<2){retries++;recoverVideo()}
 if(elapsed>9000)shareFailure=!boundVideo?t('اشتراک اعلام شد ولی مسیر ویدیو نرسید.','No video track received.'):
 boundVideo.muted||boundVideo.readyState==='ended'?t('مسیر ویدیو وصل است ولی تصویر نمی‌رسد.','The video track is not receiving frames.'):
 t('تصویر در مرورگر پخش نشد.','Video playback failed.')
 }
 let nativeConstraints,wantedDesktop='',lastShareKey=''
 function receiveVideo(value){
 nativeConstraints=value
 const name=wantedDesktop
 const quality=store.getState()['features/video-quality']?.preferredVideoQuality
 if(!name||!value||value.lastN===0||quality===0)return originalConstraints.call(conf,value)
 const current=value.constraints?.[name]
 const height=retries?Math.min(360,quality>0?quality:360):current?.maxHeight||Math.min(1080,quality>0?quality:1080)
 return originalConstraints.call(conf,{...value,
 constraints:{...value.constraints,[name]:{...current,maxHeight:height}},
 onStageSources:[name,...(value.onStageSources||[]).filter(s=>s!==name)],
 selectedSources:(value.selectedSources||[]).filter(s=>s!==name)})
 }
 if(originalConstraints)conf.setReceiverConstraints=receiveVideo
 function requestDesktop(name){
 if(name===wantedDesktop)return
 wantedDesktop=name
 if(nativeConstraints&&conf.setReceiverConstraints===receiveVideo){
 try{receiveVideo(nativeConstraints)}catch{wantedDesktop=''}
 }
 }
 function desktopSource(tr){
 return tr.jitsiTrack?.getSourceName?.()||tr.sourceName||''
 }
 function pickDesktop(tracks){
 const announced=new Set(),inactive=new Set(),remote=[]
 for(const participant of conf.getParticipants?.()||[]){
 for(const [name,info] of participant.getSources?.()?.get?.('video')||[]){
 if(info.videoType==='desktop')(info.muted?inactive:announced).add(name)
 }
 for(const jt of participant.getTracks?.()||[]){
 if(!tracks.some(tr=>tr.jitsiTrack===jt))remote.push({jitsiTrack:jt,participantId:participant.getId?.(),mediaType:jt.getType?.()})
 }
 }
 const valid=tr=>{
 const jt=tr.jitsiTrack,name=desktopSource(tr)
 if(tr.mediaType==='audio'||tr.muted||jt?.isMuted?.()||jt?.getTrack?.()?.readyState==='ended')return false
 if(!tr.local&&name&&inactive.has(name))return false
 return tr.mediaType==='screenshare'||tr.videoType==='desktop'||jt?.getVideoType?.()==='desktop'||announced.has(name)
 }
 const local=tracks.find(tr=>tr.local&&valid(tr))||conf.getLocalTracks?.()?.map(jitsiTrack=>({local:true,jitsiTrack,mediaType:jitsiTrack.getType?.()})).find(valid)
 const candidates=[...tracks.filter(tr=>!tr.local),...remote].filter(valid)
 const score=tr=>{
 const v=tr.jitsiTrack?.getTrack?.()
 return (announced.has(desktopSource(tr))?4:0)+(v?.readyState==='live'&&!v.muted&&v.enabled?8:0)+(tr.jitsiTrack===screen.meetTrack?1:0)
 }
 const available=candidates.filter(tr=>!announced.size||announced.has(desktopSource(tr))||!desktopSource(tr))
 available.sort((a,b)=>score(b)-score(a))
 const selected=local||available[0]
 requestDesktop(local?'':(selected&&desktopSource(selected))||announced.values().next().value||'')
 return selected
 }
 function refreshContent(state,tracks){
 const desktop=pickDesktop(tracks)
 const track=desktop?.jitsiTrack
 const source=track?.getOriginalStream?.()||desktop?.getOriginalStream?.()||track?.getStream?.()||null
 const videoTrack=track?.getTrack?.()||source?.getVideoTracks?.().find(v=>v.readyState==='live')
 const key=desktop?(desktopSource(desktop)||desktop.participantId||track||source):wantedDesktop
 if(videoTrack!==boundVideo||screen.meetTrack!==track||key!==lastShareKey||(!videoTrack&&source&&source!==screenStream)){
 boundVideo=videoTrack;waitingSince=0;retries=0;shareFailure=''
 const started=!!key&&(key!==lastShareKey||desktop?.local&&!screen.meetLocal)
 lastShareKey=key
 screen.meetLocal=!!desktop?.local
 screen.meetTrack?.detach?.(screen)
 screen.meetTrack=track
 screenStream=source||track||null
 clearTimeout(shareTimeout);sharingError=""
 screen.srcObject=null
 if(track?.attach){try{track.attach(screen)}catch{sharingError=t('نمایش تصویر ممکن نشد','Screen preview failed')}}
 if(videoTrack&&(!screen.srcObject?.getVideoTracks?.().includes(videoTrack)||screen.srcObject.getVideoTracks().length!==1)){
 screen.srcObject=new MediaStream([videoTrack])
 }else if(!screen.srcObject&&source)screen.srcObject=source
 updateStage()
 if(started)openPanel(6)
 else if(!key)clearTemporary(6)
 }
 if(screenStream&&screen.paused&&screen.srcObject&&!screen.hidden)screen.play().catch(()=>{})
 monitorShare()
 showShare()
 const special=state['features/whiteboard']?.isOpen||state['features/etherpad']?.editing||!!state['features/shared-video']?.videoUrl
 const nextSlot=state['features/whiteboard']?.isOpen?7:1
 const changed=nextSlot!==nativeSlot
 if(previousSpecial&&(!special||changed)&&(nativeSlot!==1||!currentFile))clearTemporary(nativeSlot)
 nativeSlot=nextSlot
 if(special&&(!previousSpecial||changed)&&!boxes[nativeSlot])openPanel(nativeSlot)
 previousSpecial=!!special
 page.classList.toggle('meet-special',!!special&&!panels[nativeSlot].hidden)
 if(special)fit()
 }
 function closeContent(){
 stopDirect().catch(()=>{})
 if(conf.setReceiverConstraints===receiveVideo){
 requestDesktop('')
 conf.setReceiverConstraints=originalConstraints
 }
 disposed=true;clearTimeout(shareTimeout);clearInterval(timer);release()
 screen.meetTrack?.detach?.(screen);screen.srcObject=null;page.classList.remove('meet-special','meet-board')
 if(scope&&!changingRoom&&currentFile?.mine)rpc('stop',{key:currentFile.key}).catch(()=>{})
 }
const groupForm=node('form','meet-group-form'),groupInput=node('input'),groupList=node('div','meet-group-list')
 const groupNotice=node('small'),groupAuto=button(t('تقسیم خودکار','Auto assign'),()=>assignGroups())
 groupNotice.setAttribute('role','status')
 groupInput.placeholder=t('نام اتاق جدید','New room name');groupInput.maxLength=80
 const create=node('button','',t('ایجاد اتاق','Create room'))
 create.type='submit';groupForm.append(groupInput,create)
 panels[0].insertBefore(groups,people)
 groups.hidden=true
 panels[5].hidden=true
 const peopleTitle=panels[0].querySelector('.meet-h b')
 const roomTabs=node('div','meet-room-tabs')
 const userTab=button(names[0],()=>{setGroupMode(false);refresh(store.getState())})
 const roomTab=button(t('گروه‌ها','Groups'),()=>{setGroupMode(true);refresh(store.getState())})
 roomTabs.append(userTab,roomTab);roomTabs.hidden=true
 panels[0].firstChild.after(roomTabs)
 let groupMode=false,hadRooms=false,dragging=null
 let roleDrag=null
 function roleTarget(el,index){
 if(!index||!isHost())return
 el.ondragover=e=>{if(roleDrag){e.preventDefault();e.dataTransfer.dropEffect='move';el.classList.add('meet-role-target')}}
 el.ondragleave=()=>el.classList.remove('meet-role-target')
 el.ondrop=async e=>{
 el.classList.remove('meet-role-target')
 if(!roleDrag||!isHost())return
 e.preventDefault()
 const p=roleDrag;roleDrag=null
 if(p.local||!profile(p)||profile(p).originalHost||role(p)===index-1)return
 const next=['','host','presenter','participant'][index],before=role(p)
 if(index===1&&!confirm(t('دسترسی کامل میزبان داده شود؟','Grant full host access?')))return
 try{
 if(index===1&&!conf.grantOwner||before===0&&!conf.revokeOwner)throw Error()
 await rpc('role',{member:member(p),role:next})
 try{
 if(index===1)await conf.grantOwner(p.id)
 else if(before===0)await conf.revokeOwner(p.id)
 }catch(err){await rpc('role',{member:member(p),role:['host','presenter','participant'][before]});throw err}
 await readRights()
 }catch{notice(t('تغییر نقش انجام نشد','Role change failed'))}
 }
 }
 let groupSignature='',savingGroups=false
 const folded=new Set()
 async function syncGroups(){
 if(!host||!ticket.access||savingGroups||disposed||!canManage())return
 const list=roomList()
 if(!list.some(r=>r.isMainRoom))return
 const rooms=list.filter(r=>!r.isMainRoom).map(r=>({id:r.id,members:Object.values(r.participants||{}).map(p=>p.userContext?.id).filter(m=>typeof m==='string')}))
 const signature=JSON.stringify(rooms)
 if(signature===groupSignature)return
 savingGroups=true
 try{await rpc('group-list',{rooms});groupSignature=signature}
 catch{groupNotice.textContent=t('همگام‌سازی اتاق‌ها انجام نشد','Room sync failed')}
 finally{savingGroups=false}
 }
 const userRows=new Map()
 function setGroupMode(on){
 groupMode=on;people.hidden=on;groups.hidden=!on;roomTabs.hidden=!on&&!hadRooms
 userTab.setAttribute('aria-pressed',String(!on));roomTab.setAttribute('aria-pressed',String(on))
 peopleTitle.textContent=names[0]
 prevRoster='';groupHash='';finishDrag()
 }
 function finishDrag(){
 dragging=null
 for(const el of groups.querySelectorAll('.meet-drop,.meet-drag'))el.classList.remove('meet-drop','meet-drag')
 }
 function moveUser(from,jid,destination){
 const rooms=roomList(),source=rooms.find(r=>r.id===from),target=rooms.find(r=>r.jid===destination)
 if(!canManage()||!target||!source||source===target||!jid||jid===conf.room?.myroomjid)return
 const person=Object.values(source.participants||{}).find(x=>x.jid===jid&&!x.isHidden)
 if(!person)return
 changeGroup('sendParticipantToRoom',jid,destination)
 }
 function dropZone(card,room){
 const accepts=()=>dragging&&dragging.from!==room.id&&room.jid&&canManage()
 card.ondragover=e=>{
 if(!accepts())return
 e.preventDefault();e.dataTransfer.dropEffect='move';card.classList.add('meet-drop')
 }
 card.ondragleave=e=>{if(!card.contains(e.relatedTarget))card.classList.remove('meet-drop')}
 card.ondrop=e=>{
 if(!accepts())return
 e.preventDefault()
 const {from,jid}=dragging;finishDrag();moveUser(from,jid,room.jid)
 }
 }
 groups.classList.add('meet-groups');groups.append(groupForm,groupAuto,groupNotice,groupList)
 groups.onkeydown=groups.onkeyup=e=>e.stopPropagation()
 let groupHash='',switching=false
 const roomState=()=>store.getState()['features/breakout-rooms']||{}
 const compareNames=(a,b)=>String(a||'').localeCompare(String(b||''),'fa',{numeric:true})
 const roomList=()=>Object.values(roomState().rooms||{}).sort((a,b)=>Number(!!b.isMainRoom)-Number(!!a.isMainRoom)||compareNames(a.name,b.name)||compareNames(a.id,b.id))
 const canManage=()=>isHost()&&!!groupApi?.isSupported?.()&&!groupApi.isBreakoutRoom?.()
 const roomName=r=>r.isMainRoom?t('اتاق اصلی','Main room'):r.name||t('اتاق گروهی','Breakout room')
 function openGroups(){
 if(blocked(5))return
 openPanel(0);setGroupMode(true);refresh(store.getState())
 }
 async function changeGroup(method,...args){
 if(!canManage())return
 groupNotice.textContent=''
 try{await groupApi[method](...args)}
 catch{groupNotice.textContent=t('تغییر اتاق انجام نشد. دسترسی میزبان را بررسی کنید.','Room change failed. Check moderator privileges.')}
 }
 groupForm.onsubmit=e=>{
 e.preventDefault()
 const name=groupInput.value.trim()||t('اتاق ','Room ')+number(Math.max(1,roomList().length))
 changeGroup('createBreakoutRoom',name);groupInput.value=''
 }
 function assignGroups(){
 const rooms=roomList().filter(r=>!r.isMainRoom)
 if(!rooms.length||!canManage())return
 const members=Object.values(roomList().find(r=>r.isMainRoom)?.participants||{}).filter(p=>p.jid&&p.role!=='moderator'&&!p.isHidden)
 if(!members.length){groupNotice.textContent=t('کاربری برای تقسیم در اتاق اصلی نیست.','No participants to assign.');return}
 for(let i=members.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[members[i],members[j]]=[members[j],members[i]]}
 members.forEach((p,i)=>changeGroup('sendParticipantToRoom',p.jid,rooms[i%rooms.length].jid))
 }
 async function enterGroup(r){
 if(switching||!roomList().some(x=>x.id===r.id)||!r.isMainRoom&&roomState().joinRestricted&&store.getState()['features/base/participants']?.local?.role!=='moderator')return
 const app=window.APP,state=store.getState(),tracks=state['features/base/tracks']||[]
 const muted=kind=>!tracks.some(x=>x.local&&x.mediaType===kind&&!x.muted&&x.videoType!=='desktop')
 const options={isBreakoutRoom:true,startWithAudioMuted:muted('audio'),startWithVideoMuted:muted('video')}
 switching=true;changingRoom=true
 try{
 store.dispatch({type:'_RESET_BREAKOUT_ROOMS'})
 await app.conference.leaveRoom(false,'switch_room')
 app.API?.notifyConferenceLeft?.(app.conference.roomName)
 await app.conference.joinRoom(r.id,options)
 }catch{switching=false;changingRoom=false;groupNotice.textContent=t('ورود به اتاق انجام نشد','Could not join room')}
 }
 function updateGroups(){
 if(!groupMode||panels[0].hidden||dragging)return
 const rooms=roomList(),manage=canManage(),current=conf.getName?.(),settings=cfg.breakoutRooms||{}
 const moderator=store.getState()['features/base/participants']?.local?.role==='moderator'
 const signature=JSON.stringify([prevRoster,rooms,current,manage,moderator,roomState().joinRestricted,groupApi?.isSupported?.()])
 if(groupHash===signature||groupList.querySelector('input:focus'))return
 groupHash=signature
 groupForm.hidden=!manage||!!settings.hideAddRoomButton
 groupAuto.hidden=!manage||!!settings.hideAutoAssignButton||!rooms.some(r=>!r.isMainRoom)
 groupNotice.textContent=!groupApi?.isSupported?.()?t('اتاق گروهی در دسترس نیست','Breakout rooms unavailable'):!rooms.length?t('هنوز اتاقی ساخته نشده','No rooms yet'):''
 groupList.replaceChildren()
 const main=rooms.find(x=>x.isMainRoom)
 if(!rooms.length)groupList.append(...userRows.values())
 for(const r of rooms){
 const card=node('section','meet-group'),line=node('div','meet-group-row'),members=Object.values(r.participants||{}).filter(p=>!p.isHidden).sort((a,b)=>compareNames(a.displayName,b.displayName)||compareNames(a.jid,b.jid))
 const label=node('bdi','',roomName(r)+' · '+number(members.length))
 label.tabIndex=0;label.setAttribute('role','button')
 label.setAttribute('aria-expanded',String(!folded.has(r.id)))
 label.onclick=()=>{if(folded.has(r.id))folded.delete(r.id);else folded.add(r.id);groupHash='';updateGroups()}
 label.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')label.click()}
 line.append(label);card.append(line)
 if(manage)dropZone(card,r)
 if(current===r.id)line.append(node('small','',t('اینجا هستید','Current room')))
 else if(r.isMainRoom||!settings.hideJoinRoomButton&&(!roomState().joinRestricted||moderator))
 line.append(button(t('ورود','Join'),()=>enterGroup(r)))
 if(manage&&!r.isMainRoom){
 const rename=button(t('تغییر نام','Rename'),()=>{
 const edit=node('input');edit.value=r.name||'';edit.maxLength=80
 const done=()=>{if(edit.value.trim())changeGroup('renameBreakoutRoom',r.jid,edit.value.trim());edit.replaceWith(label);rename.hidden=false}
 edit.onkeydown=e=>{if(e.key==='Enter')edit.blur();if(e.key==='Escape'){edit.value='';edit.blur()}}
 edit.onblur=done;rename.hidden=true;label.replaceWith(edit);edit.focus();edit.select()
 })
 if(typeof groupApi.renameBreakoutRoom==='function')line.append(rename)
 const recall=()=>{if(main)members.forEach(p=>{if(p.jid)changeGroup('sendParticipantToRoom',p.jid,main.jid)})}
 if(members.length&&main)line.append(button(t('بازگرداندن همه','Return all'),recall))
 line.append(button(t('حذف','Remove'),()=>{
 if(!confirm(t('این اتاق حذف شود؟','Remove this room?')))return
 recall();changeGroup('removeBreakoutRoom',r.jid)
 }))
 }
 for(const p of folded.has(r.id)?[]:members){
 const pid=p.jid?.split('/').pop()||p.id
 const local=p.jid&&p.jid===conf.room?.myroomjid
 const person=roster.find(x=>local?x.local:x.id===pid||x.id===p.id||p.userContext?.id&&member(x)===p.userContext.id)
 const name=person?who(person):clean(p.displayName||p.userContext?.name)||t('شرکت‌کننده','Participant')
 const row=node('div','meet-group-row'),user=userRows.get(person?.id)||node('div','meet-user')
 if(!user.childElementCount)user.append(avatar(node('i')),node('bdi','',name))
 row.append(user)
 if(manage&&p.jid&&rooms.length>1&&!local&&!person?.local&&pid!==conf.getLocalUserId?.()){
 row.draggable=true
 row.ondragstart=e=>{
 if(!canManage()||e.target.closest('select,button,input')){e.preventDefault();return}
 dragging={from:r.id,jid:p.jid}
 e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',name);row.classList.add('meet-drag')
 }
 row.ondragend=finishDrag
 const select=node('select');select.setAttribute('aria-label',t('انتقال ','Move ')+name)
 select.add(new Option(t('انتقال','Move'),''))
 for(const to of rooms)if(to.id!==r.id)select.add(new Option(roomName(to),to.jid))
 select.onchange=()=>{if(select.value)moveUser(r.id,p.jid,select.value);select.value=''}
 row.append(select)
 }
 card.append(row)
 }
 groupList.append(card)
 }
 }
 const note=node('div','meet-note'),noteTools=node('div','meet-note-tools'),noteStatus=node('small')
 notes.classList.add('meet-notepad')
 notes.append(noteTools,note,noteStatus)
 note.dir='auto';note.setAttribute('role','textbox');note.setAttribute('aria-multiline','true')
 note.setAttribute('aria-label',names[4]);note.contentEditable='false';noteTools.hidden=true
 let noteRev=0,noteDirty=false,noteSaving=false,noteTimer,noteSelection,noteOpened=Date.now()-2000
 function captureSelection(){
 const s=getSelection()
 if(s.rangeCount&&note.contains(s.getRangeAt(0).commonAncestorContainer))noteSelection=s.getRangeAt(0).cloneRange()
 }
 note.onkeyup=e=>{captureSelection();e.stopPropagation()};note.onmouseup=note.onfocusout=captureSelection
 function formatMemo(command,value){
 if(!note.isContentEditable)return
 if(command==='insertText'&&document.activeElement===note)captureSelection()
 note.focus()
 if(noteSelection&&note.contains(noteSelection.commonAncestorContainer)){
 const selection=getSelection();selection.removeAllRanges();selection.addRange(noteSelection)
 }
 document.execCommand('styleWithCSS',false,false)
 document.execCommand(command,false,value)
 captureSelection();queueNote()
 }
 for(const [key,label,text] of [['bold',t('پررنگ','Bold'),'B'],['italic',t('مورب','Italic'),'I'],['underline',t('زیرخط','Underline'),'U'],['createLink',t('افزودن پیوند','Insert link'),'↗'],['unlink',t('حذف پیوند','Remove link'),'⨯']]){
 const b=button(text,()=>{
 if(key!=='createLink')return formatMemo(key)
 const href=prompt(t('نشانی امن پیوند','HTTPS link'),'https://')
 if(!href)return
 let url;try{url=new URL(href)}catch{}
 if(url?.protocol!=='https:'||url.username||url.password||href.length>2048)return notice(t('نشانی معتبر HTTPS وارد کنید','Enter a valid HTTPS address'))
 if(!noteSelection||noteSelection.collapsed){
 formatMemo('insertText',url.href)
 const selection=getSelection(),range=selection.rangeCount&&selection.getRangeAt(0)
 if(!range||range.endContainer.nodeType!==3||range.endOffset<url.href.length)return
 range.setStart(range.endContainer,range.endOffset-url.href.length);captureSelection()
 }
 formatMemo(key,url.href)
 })
 b.dataset.command=key;b.title=label;b.setAttribute('aria-label',label)
 b.onmousedown=e=>e.preventDefault();noteTools.append(b)
 }
 const fonts=node('select'),ink=node('input')
 for(const font of ['MeetUI','Tahoma','Arial','Georgia','monospace'])fonts.add(new Option(font==='MeetUI'?t('پیش‌فرض','Default'):font,font))
 fonts.title=t('قلم','Font');fonts.onchange=()=>formatMemo('fontName',fonts.value)
 ink.type='color';ink.value='#427ce6';ink.title=t('رنگ متن','Text color');ink.onchange=()=>formatMemo('foreColor',ink.value)
 noteTools.append(fonts,ink)
 note.onbeforeinput=e=>{if(e.inputType==='insertParagraph'){e.preventDefault();formatMemo('insertLineBreak')}}
 note.onpaste=e=>{e.preventDefault();formatMemo('insertText',e.clipboardData.getData('text/plain'))}
 note.ondrop=e=>e.preventDefault()
 note.onclick=e=>{
 const a=e.target.closest('a')
 if(a){e.preventDefault();if(!note.isContentEditable||e.ctrlKey||e.metaKey)window.open(a.href,'_blank','noopener,noreferrer')}
 }
 function memoRuns(){
 const runs=[]
 function walk(el,style){
 if(el.nodeType===3){if(el.data)runs.push({...style,text:el.data});return}
 const next={...style}
 if(el.matches('b,strong'))next.b=true
 if(el.matches('i,em'))next.i=true
 if(el.matches('u'))next.u=true
 if(el.matches('a'))next.url=el.href
 if(el.matches('font[color]'))next.color=el.getAttribute('color')
 if(el.matches('font[face]'))next.font=el.getAttribute('face')
 if(el.matches('br')){runs.push({text:'\n'});return}
 if(el!==note&&el.matches('div,p')&&el.previousSibling)runs.push({text:'\n'})
 if(el!==note&&el.matches('div,p')&&el.childNodes.length===1&&el.firstChild.nodeName==='BR')return
 for(const child of el.childNodes)walk(child,next)
 }
 walk(note,{})
 return runs
 }
 function renderMemo(memo){
 noteSelection=null;note.replaceChildren()
 for(const run of memo.runs){
 let el=document.createTextNode(run.text)
 const wrap=tag=>{const parent=node(tag);parent.append(el);el=parent}
 if(run.font||run.color){wrap('font');if(run.color)el.color=run.color;if(run.font)el.face=run.font}
 if(run.b)wrap('b')
 if(run.i)wrap('i')
 if(run.u)wrap('u')
 if(run.url&&/^https:\/\//i.test(run.url)){wrap('a');el.href=run.url;el.target='_blank';el.rel='noopener noreferrer'}
 note.append(el)
 }
 styleInk();noteRev=memo.rev
 }
 function styleInk(){for(const el of note.querySelectorAll("font[color]"))el.style.setProperty("--memo-ink",el.color)}
 function queueNote(){
 styleInk()
 if(!note.isContentEditable)return
 noteDirty=true;noteStatus.textContent=t('در حال ذخیره…','Saving…')
 clearTimeout(noteTimer);noteTimer=setTimeout(saveMemo,380)
 }
 note.oninput=queueNote
 async function saveMemo(){
 if(!noteDirty||noteSaving||disposed)return
 noteSaving=true;noteDirty=false
 try{
 const saved=await rpc('note-write',{runs:memoRuns(),rev:noteRev})
 noteRev=saved.rev
 noteStatus.textContent=t('ذخیره شد','Saved')
 }catch(e){
 noteDirty=true
 noteStatus.textContent=e.status===409?t('یادداشت هم‌زمان تغییر کرد. متن خود را کپی کنید و نسخهٔ تازه را بگیرید.','Another edit was saved. Copy your draft and reload the note.'):t('ذخیره نشد. دسترسی و طول متن را بررسی کنید.','Save failed. Check access and text length.')
 if(e.status===409)noteStatus.append(button(t('دریافت نسخه تازه','Reload note'),()=>{noteDirty=false;noteStatus.textContent='';readRights()}))
 return
 }finally{noteSaving=false}
 if(noteDirty)await saveMemo()
 }
 function syncMemo(data){
 const write=mine('notes')
 noteTools.hidden=!write
 if(note.isContentEditable!==write)note.contentEditable=String(write)
 if(!write){if(noteDirty)renderMemo(data.memo||{rev:0,runs:[]});noteDirty=false;clearTimeout(noteTimer)}
 if(data.memo&&data.memo.rev>noteRev&&!noteDirty&&!noteSaving)renderMemo(data.memo)
 if(host&&data.noteOpen>noteOpened){noteOpened=data.noteOpen;if(!boxes[4])openPanel(4)}
 }

 const who=p=>clean(p.name||p.displayName||p.userContext?.name||(p.local?ticket.displayName:''))||t('شرکت‌کننده','Participant')
 const role=p=>{
 const r=profile(p)?.role||(p.local?ticket.role:p.userContext?.classRole)
 return r==='host'||!r&&p.role==='moderator'?0:r==='presenter'?1:2
 }
 const avatar=(el,p)=>{el.className='meet-avatar';el.setAttribute('aria-hidden','true');return el}
 const tabs=node('div','meet-tabs'),threads=node('select'),colors=node('select')
 const publicTab=button(t('عمومی','Public'),()=>switchTo(''))
 const privateTab=button('',()=>switchTo(nextUnread||lastThread||'*'))
 const sentColors=new Map(),messageColors=new WeakMap(),pendingColors=[]
 const colorEvent=window.JitsiMeetJS?.events?.conference?.ENDPOINT_MESSAGE_RECEIVED||'conference.endpoint_message_received'
 function receiveColor(sender,data){
 if(data?.type!=='meet.chat.color'||!palette.includes(data.color)||typeof data.id!=='string'||data.id.length>128||!sender?.getId?.())return
 sentColors.set(sender.getId()+'|'+data.id,data.color)
 if(sentColors.size>1500)sentColors.delete(sentColors.keys().next().value)
 paint(true)
 }
 function rememberColor(m,local){
 const own=m.participantId===local,key=m.participantId+'|'+m.messageId
 if(messageColors.has(m))return
 if(own){
 const i=pendingColors.findIndex(p=>p.message===m.message&&p.to===(m.privateMessage?m.recipientId:''))
 const chosen=i<0?colors.value:pendingColors.splice(i,1)[0].color
 messageColors.set(m,chosen)
 if(i>=0&&archiveEnabled&&!m.privateMessage&&!m.recipientId)archivePublic(m.message,chosen)
 if(i>=0&&m.messageId&&(!m.privateMessage||m.recipientId)){
 try{
 const result=conf.sendEndpointMessage?.(m.privateMessage?m.recipientId:'',{type:'meet.chat.color',id:m.messageId,color:chosen})
 result?.catch?.(()=>{})
 }catch{}
 }
 }else{
 const chosen=sentColors.get(key)||conf.getParticipantById?.(m.participantId)?.getProperty?.('meetChatColor')
 if(palette.includes(chosen))messageColors.set(m,chosen)
 }
 }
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
 conf.on?.(colorEvent,receiveColor)
 colors.onchange=()=>{prefs.color=colors.value;save();publishColor();paint(true)}
 threads.setAttribute('aria-label',t('مخاطب خصوصی','Private recipient'))
 threads.onchange=()=>switchTo(threads.value)
 const stream=node('div','meet-messages'),composer=node('form','meet-composer'),field=node('input')
 field.maxLength=2000;field.required=true
 const send=node('button','',t('ارسال','Send'))
 const chatMenu=node('div','meet-menu meet-chat-options'),chatHeader=panels[3].firstChild
 let chatRule={},chatBusy=false
 const hiddenMessages=new WeakSet()
 const archiveEnabled=!!ticket.access&&!scope&&!blocked(3)
 let historyRows=[],historyMore=false,historyStarted=false,historyBusy=false,historyEpoch=0
 async function loadHistory(){
 if(!archiveEnabled||historyBusy)return
 historyStarted=historyBusy=true
 const epoch=historyEpoch
 try{
 const page=await rpc('chat-history',{before:historyRows[0]?.seq})
 if(disposed||epoch!==historyEpoch)return
 const older=historyRows.length>0,top=stream.scrollTop,height=stream.scrollHeight
 historyRows=page.rows.concat(historyRows);historyMore=page.more
 paint(true)
 if(!thread&&older)stream.scrollTop=top+stream.scrollHeight-height
 }catch{historyMore=true;paint(true)}
 finally{historyBusy=false}
 }
 async function archivePublic(body,color){
 const data={body,color,msgid:crypto.randomUUID(),cleared:chatRule.cleared||0}
 try{await rpc('chat-post',data)}
 catch{
 if(disposed||data.cleared!==(chatRule.cleared||0))return
 try{await rpc('chat-post',data)}
 catch{notice(t('پیام در تاریخچه ذخیره نشد','Message could not be archived'))}
 }
 }
 async function exportChat(){
 chatMenu.hidden=true
 try{
 const blob=await rpc('chat-export'),a=node('a')
 a.href=URL.createObjectURL(blob);a.download='chat-'+new Date().toISOString().slice(0,10)+'.txt'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }catch{notice(t('دریافت تاریخچه انجام نشد','Chat export failed'))}
 }
 function syncChat(rule){
 if(!rule||(chatRule.rev||0)>=rule.rev)return
 if(rule.cleared&&rule.cleared!==chatRule.cleared){
 historyEpoch++;historyRows=[];historyMore=false
 for(const m of store.getState()['features/chat']?.messages||[]){
 if(!m.timestamp||Number(m.timestamp)<=rule.cleared){
 hiddenMessages.add(m)
 if(m.messageId&&!m.isModerated&&!m.lobbyChat&&!m.fileMetadata)store.dispatch({type:'MODERATE_MESSAGE',messageId:m.messageId})
 }
 }
 sentColors.clear();pendingColors.length=0
 }
 chatRule=rule
 chatMenu.hidden=true;paint(true)
 }
 async function moderate(change){
 if(!host||chatBusy)return
 if(change.clear&&!confirm(t('تاریخچهٔ عمومی حذف شود و پیام‌های عمومی و خصوصی از نمای همه پاک شوند؟','Delete the public archive and clear public and private messages from everyone’s chat view?')))return
 chatBusy=true
 try{syncChat(await rpc('chat-set',change))}
 catch{notice(t('تغییر گفت‌وگو انجام نشد','Chat update failed'))}
 finally{chatBusy=false}
 }
 const chatOptions=button('•••',()=>{
 chatMenu.hidden=!chatMenu.hidden
 if(chatMenu.hidden)return
 chatMenu.replaceChildren(node('span','',t('رنگ پیام من','My message color')),colors)
 if(host)chatMenu.append(button(chatRule.locked?t('باز کردن گفت‌وگو','Unfreeze chat'):t('قفل گفت‌وگو','Freeze chat'),()=>moderate({locked:!chatRule.locked})),
 button(t('پاک کردن همهٔ پیام‌ها','Clear all messages'),()=>moderate({clear:true})))
 if(archiveEnabled){
 if(host)chatMenu.append(button(t('خروجی گفت‌وگوی عمومی (TXT)','Export public chat (TXT)'),exportChat))
 chatMenu.append(node('small','',t('پیام‌های عمومی در اتاق ذخیره می‌شوند.','Public messages are saved in this room.')))
 }
 })
 chatOptions.title=t('تنظیمات گفت‌وگو','Chat settings');chatOptions.setAttribute('aria-label',chatOptions.title)
 chatHeader.insertBefore(chatOptions,chatHeader.querySelector('.meet-zoom-button'))
 chatMenu.hidden=true;panels[3].append(chatMenu)
 tabs.append(publicTab,privateTab)

 composer.append(field,send);chat.append(tabs,threads,stream,composer)
 note.onkeydown=e=>e.stopPropagation()
 for(const target of [composer,threads,colors])target.onkeydown=target.onkeyup=e=>e.stopPropagation()
 let thread='',lastThread='',nextUnread='',signature='',prevMessages,roster=[],menuTarget
 const drafts=new Map(),seen=new WeakSet(),known=new Map()
 const context=node('div','meet-context')
 context.hidden=true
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
 if(!host){if(panels[3].hidden)openPanel(3)}
 else{boxes[3]??=[58,32,42,68];place(3);panels[3].style.zIndex=z+=2}
 switchTo(target);field.focus()
 }
 function switchTo(target){
 drafts.set(thread,field.value);thread=target
 if(thread)lastThread=thread
 field.value=drafts.get(thread)||''
 paint(true);stream.scrollTop=stream.scrollHeight
 }
const rightsNames={audio:t('میکروفون','Microphone'),video:t('دوربین','Camera'),desktop:names[6],documents:t('بارگذاری اسناد','Upload documents'),board:t('نوشتن روی وایت‌برد','Edit whiteboard'),notes:t('ویرایش یادداشت','Edit notes')}
 let policy={members:{}},rightsBusy=false,boardRequest=Date.now()-10000
 const member=p=>{
 if(p.local)return policy.self
 const remote=conf.getParticipantById?.(p.id)
 const verified=[remote?.getIdentity?.()?.user?.id,p.userContext?.id].find(k=>k&&Object.hasOwn(policy.members,k))
 if(verified)return verified
 const advertised=remote?.getProperty?.('meetSession')
 return advertised&&policy.members[advertised]?.endpoint===p.id?advertised:undefined
 }
 let announced=false
 const requests=node('div','meet-screen-requests')
 requests.hidden=true;requests.setAttribute('aria-live','polite');root.append(requests)
 let requestSignature=''
 function displayRequests(data){
 if(!host)return
 const entries=Object.entries(data.members).filter(([,x])=>x.screenRequested)
 const signature=JSON.stringify(entries.map(([key])=>key))
 if(signature===requestSignature)return
 requestSignature=signature;requests.replaceChildren();requests.hidden=!entries.length
 for(const [key,x] of entries){
 const row=node('div')
 row.append(node('bdi','',x.requestName||t('شرکت‌کننده','Participant')),node('span','',t('درخواست اشتراک صفحه','Screen sharing request')))
 for(const enabled of [true,false])row.append(button(enabled?t('اجازه دادن','Allow'):t('رد','Decline'),async()=>{
 if(row.inert)return
 row.inert=true
 try{
 const result=await rpc('rights-set',{targets:[key],permission:'desktop',enabled})
 applyRights(result)
 if(enabled)notice(t('مجوز صادر شد. کاربر باید صفحه را انتخاب کند.','Approved. The user must choose a screen.'))
 }catch{row.inert=false;notice(t('پاسخ ارسال نشد','Could not send response'))}
 }))
 requests.append(row)
 }
 }
 const profile=p=>Object.hasOwn(policy.members,member(p))?policy.members[member(p)]:undefined
 const permission=(p,k)=>profile(p)?.rights[k]??(role(p)<2||ticket.config?.['rights.'+k]===true)
 const mine=k=>permission({local:true},k)
 const message=node('div','meet-rights-note')
 message.hidden=true;message.setAttribute('role','status');root.append(message)
 let hideNotice
 function notice(text){
 message.textContent=text;message.hidden=false;clearTimeout(hideNotice)
 hideNotice=setTimeout(()=>message.hidden=true,3500)
 }
 function applyRights(data){
 if(disposed)return
 const old=policy.members[policy.self],self=data.members[data.self]
 if(!self)return
 if(old?.screenRequested&&!self.screenRequested&&!self.rights.desktop)notice(t('درخواست رد شد یا زمان آن پایان یافت.','Request declined or expired.'))
 policy=data
 if(host!==(self.role==='host')){
 host=self.role==='host';ticket.role=self.role
 root.classList.toggle('meet-viewer',!editable());picker.disabled=!host;reset.hidden=!host
 for(const panel of panels)panel.querySelector('.meet-h').lastElementChild.hidden=!editable()
 more.hidden=false;rebuildMenus();prevRoster=''
 }
 renderWeb(data.panels||[])
 if(data.title&&title.textContent!==data.title)title.textContent=data.title
 paintReactions()
 receiveLayout(data.layout)
 syncChat(data.chat);if(archiveEnabled&&!historyStarted)loadHistory();syncMemo(data);syncCameras(data.cameras)
 displayRequests(data)
 if(old){
 const changes=Object.keys(rightsNames).filter(k=>old.rights[k]!==self.rights[k])
 if(changes.length)notice(changes.map(k=>rightsNames[k]+(self.rights[k]?t(' فعال شد',' enabled'):t(' غیرفعال شد',' disabled'))).join(' · '))
 }
 if(!host&&presenting===(self.role!=='participant')&&(!old||['desktop','board','documents','notes'].some(k=>old.rights[k]!==self.rights[k])))rebuildMenus()
 if(presenting!==(self.role!=='participant')){
 presenting=self.role!=='participant';rebuildMenus();lastPoll='';lastCount=-1;pollDraft=false;pollBody.replaceChildren();surveyRequest()
 }
 if(data.boardRequest>boardRequest&&isHost()){
 boardRequest=data.boardRequest
 if(!store.getState()['features/whiteboard']?.collabDetails){openPanel(7);startBoard()}
 }
 refresh(store.getState())
 }
 async function readRights(){
 if(!ticket.access||rightsBusy||disposed)return
 rightsBusy=true
 try{applyRights(await rpc('rights',{endpoint:conf.myUserId?.()||store.getState()['features/base/participants']?.local?.id}))}
 catch(err){if(!policy.self)notice(t('دسترسی‌ها دریافت نشد. دوباره وارد اتاق شوید.','Permissions unavailable. Rejoin the room.'))}
 finally{rightsBusy=false}
 }
 const lastActions=new Map()
 function throttle(key,action){
 const now=Date.now()
 if(now-(lastActions.get(key)||0)<2400)return
 lastActions.set(key,now)
 try{Promise.resolve(action()).catch(()=>lastActions.delete(key))}catch{lastActions.delete(key)}
 }
 function enforce(state,all,tracks){
 docButton.hidden=!mine('documents')
 choose.hidden=docButton.hidden||!!media||busy
 const hint=docButton.hidden?t('هنوز محتوایی به اشتراک گذاشته نشده','No content shared'):t('چه فایلی می‌خواهید ارائه کنید؟ سند، اسلاید، تصویر، ویدیو یا صدا','What would you like to share? Documents, slides, images, video or audio')
 if(empty.textContent!==hint)empty.textContent=hint
 const board=page.querySelector('.excalidraw-wrapper')
 if(board&&board.inert!==(!host&&!mine('board')))board.inert=!host&&!mine('board')
 const local=state['features/base/participants']?.local
 if(!local)return
 if(!announced&&policy.self&&conf.setLocalParticipantProperty){
 try{conf.setLocalParticipantProperty('meetSession',policy.self);announced=true}catch{}
 }
 const av=state['features/av-moderation']||{}
 for(const k of ['audio','video','desktop']){
 if(!mine(k)){
 for(const tr of tracks){
 if(!tr.local||tr.muted||tr.jitsiTrack?.isMuted?.())continue
 const type=tr.mediaType==='screenshare'||tr.videoType==='desktop'||tr.jitsiTrack?.getVideoType?.()==='desktop'?'desktop':tr.mediaType
 if(type===k)throttle('stop-'+k,()=>{
 if(k==='desktop'){
 if(directTrack)return stopDirect()
 const app=window.APP.conference
 if(app?._untoggleScreenSharing)return app._untoggleScreenSharing()
 return tr.jitsiTrack?.getOriginalStream?.()?.getTracks().forEach(t=>t.stop())
 }
 return k==='audio'?window.APP.conference.muteAudio(true):window.APP.conference.muteVideo(true)
 })
 }
 }
 if(!isHost()||!conf.isAVModerationSupported?.())continue
 if(!av[k+'ModerationEnabled']){throttle('enable-'+k,()=>conf.enableAVModeration(k));continue}
 for(const p of all){
 if(p.local||p.role==='moderator'||!profile(p))continue
 const ok=permission(p,k),approved=!!av[k+'Whitelist']?.[p.id]
 if(ok!==approved)throttle(k+p.id+ok,()=>ok?conf.avModerationApprove(k,p.id):conf.avModerationReject(k,p.id))
 }
 }
 }
 const isHost=()=>ticket.role==='host'&&store.getState()['features/base/participants']?.local?.role==='moderator'
 function accessMenu(e,p,row){
 e.preventDefault()
 const chatAllowed=p&&canSend(store.getState(),p)
 const manage=isHost()&&(!p||role(p)!==0)
 if(p&&!manage&&!chatAllowed)return
 context.replaceChildren();context.hidden=false
 if(p)menuTarget=p.id
 if(chatAllowed)context.append(button(t('گفت‌وگوی خصوصی','Private chat'),()=>{context.hidden=true;showChat(menuTarget)}))
 if(!p&&!host&&allowed('desktop')&&!mine('desktop'))context.append(button(t('درخواست اشتراک صفحه','Request screen sharing'),()=>{context.hidden=true;toggleScreenShare()}))
 if(!p&&!host)context.append(button(labels.info,()=>{context.hidden=true;resourcesView('info')}))
 if(!p&&!host)context.append(button(labels.qa,()=>{context.hidden=true;resourcesView('qa')}))
 if(!p)context.append(button(names[5],()=>{context.hidden=true;openGroups()}),button(t('مدیریت کاربران','Manage users'),()=>{context.hidden=true;store.dispatch({type:'PARTICIPANTS_PANE_OPEN'})}))
 if(manage){
 const targets=p?[p]:roster.filter(x=>!x.local&&role(x)===2)
 context.append(node('strong','meet-menu-label',p?who(p):t('همهٔ شرکت‌کنندگان حاضر','All current participants')))
 if(!targets.length)context.append(node('small','',t('شرکت‌کننده‌ای حاضر نیست','No participants')))
 else if(targets.some(x=>!profile(x)))context.append(node('small','',t('در انتظار اتصال کاربران','Waiting for user identities')))
 else {
 const change=async(permission,enabled)=>{
 if(rightsBusy){notice(t('کمی صبر کنید','Please wait'));return}
 rightsBusy=true
 try{
 const data=await rpc('rights-set',{permission,enabled,targets:targets.map(member)})
 applyRights(data)
 for(const x of targets)for(const k of ['audio','video','desktop']){
 if((k===permission||permission==='presenter')&&!profile(x)?.rights[k])try{conf.muteParticipant?.(x.id,k)}catch{}
 }
 context.hidden=true
 notice(t('دسترسی‌ها به‌روز شد','Permissions updated'))
 }catch{notice(t('تغییر دسترسی انجام نشد','Permission update failed'))}
 finally{rightsBusy=false}
 }
 if(p)context.append(button(role(p)===1?t('تبدیل به شرکت‌کننده','Make participant'):t('تبدیل به ارائه‌دهنده','Make presenter'),()=>change('presenter',role(p)!==1)))
 for(const [k,label] of Object.entries(rightsNames)){
 const line=node('div','meet-right-line'),amount=targets.filter(x=>permission(x,k)).length
 const requested=k==='desktop'&&p&&profile(p)?.screenRequested
 line.append(node('span','',requested?t('درخواست اشتراک صفحه','Screen request'):label))
 if(p&&(k==='audio'||k==='video')){
 const enabled=!!amount
 const icon=tool((enabled?t('گرفتن مجوز ','Revoke '):t('دادن مجوز ','Grant '))+label,'',()=>change(k,!enabled))
 icon.className='meet-permission'+(enabled?'':' off')
 icon.innerHTML=(k==='audio'?mic:cam).innerHTML
 icon.setAttribute('aria-pressed',String(enabled))
 line.append(icon);context.append(line);continue
 }
 for(const enabled of [true,false]){
 const action=button(enabled?t('فعال','Allow'):t('بسته','Deny'),()=>change(k,enabled))
 action.disabled=!requested&&(enabled?amount===targets.length:amount===0)
 action.setAttribute('aria-pressed',String(action.disabled));line.append(action)
 }
 context.append(line)
 }
 }
 }
 const rect=bounds(page),r=bounds(row)
 context.style.left=Math.max(0,Math.min((pointer(e)[0]||r.left)-rect.left,rect.width-context.offsetWidth))+'px'
 context.style.top=Math.max(0,Math.min((pointer(e)[1]||r.bottom)-rect.top,rect.height-context.offsetHeight))+'px'
 }
 composer.onsubmit=async e=>{
 e.preventDefault()
 if(chatRule.locked||chatBusy)return
 const original=field.value,target=thread
 if(ticket.access){
 chatBusy=true
 try{syncChat(await rpc('chat-check'))}
 catch{notice(t('وضعیت گفت‌وگو دریافت نشد','Chat status unavailable'));return}
 finally{chatBusy=false}
 if(chatRule.locked||thread!==target||field.value!==original||disposed)return
 }
 const state=store.getState(),message=field.value.trim()
 const peer=thread?state['features/base/participants'].remote.get(thread):undefined
 if(!message||thread&&!peer||!canSend(state,peer))return
 // SEND_MESSAGE reads the current recipient synchronously. Never fall back to a public send.
 store.dispatch({type:'SET_PRIVATE_MESSAGE_RECIPIENT',participant:peer})
 try{
 const latest=store.getState(),c=latest['features/chat']
 if((c.privateMessageRecipient?.id||'')!==thread||!canSend(latest,peer)||thread&&latest['features/base/participants'].remote.get(thread)!==peer)return
 pendingColors.push({message,to:thread,color:colors.value});if(pendingColors.length>40)pendingColors.shift()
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
 const enabled=!chatRule.locked&&(thread?peers.has(thread)&&canSend(state,peers.get(thread)):canSend(state))
 const key=[prevRoster,thread,enabled,panels[3].hidden,document.hidden,!!c.isOpen].join('|')
 if(!force&&signature===key&&prevMessages===c.messages)return
 signature=key;prevMessages=c.messages
 const follow=stream.scrollHeight-stream.scrollTop-stream.clientHeight<45
 const messages=[],unread=new Map(),choices=new Map()
 for(const p of peers.values())if(canSend(state,p))choices.set(p.id,who(p))
 for(const m of c.messages||[]){
 if(hiddenMessages.has(m)||chatRule.cleared&&Number(m.timestamp)<=chatRule.cleared)continue
 if(m.lobbyChat||m.sentToVisitor||m.isDeleted||m.isModerated||m.isReaction||typeof m.message!=='string')continue
 const own=m.participantId===local
 const target=m.privateMessage?(own?m.recipientId:m.participantId):''
 if(m.privateMessage&&(!target||!own&&m.recipientId&&m.recipientId!==local))continue
 if(target){
 if(!choices.has(target))choices.set(target,known.get(target)||clean(own?m.recipient:m.displayName)||t('کاربر','User'))
 if(!own&&target===thread&&!panels[3].hidden&&!document.hidden&&!c.isOpen)seen.add(m)
 if(!own&&!seen.has(m))unread.set(target,(unread.get(target)||0)+1)
 }
 rememberColor(m,local)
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
 field.placeholder=chatRule.locked?t('گفت‌وگو قفل است','Chat is frozen'):!enabled?t('ارسال در دسترس نیست','Sending unavailable'):thread?t('پیام خصوصی به ','Private message to ')+choices.get(thread):t('پیام به همه…','Message everyone…')
 stream.replaceChildren()
 if(thread==='*')stream.append(node('small','',count?t('از فهرست بالا پیام‌های خوانده‌نشده را باز کنید','Choose an unread conversation above'):t('پیام خصوصی خوانده‌نشده ندارید','No unread private messages')))
 if(!thread){
 if(historyMore)stream.append(button(t('پیام‌های قدیمی‌تر','Older messages'),loadHistory))
 for(const m of historyRows){
 const row=node('div','meet-message')
 row.style.setProperty('--sender',palette.includes(m.color)?m.color:palette[0])
 row.title=new Date(m.at).toLocaleString(en?'en':'fa')
 row.append(node('bdi','',m.name),node('div','',m.body))
 stream.append(row)
 }
 }
 for(const m of thread?messages.slice(-150):messages){
 const row=node('div','meet-message'),own=m.participantId===local
 const color=sentColors.get(m.participantId+'|'+m.messageId)||messageColors.get(m)
 row.style.setProperty('--sender',palette.includes(color)?color:palette[0])
 row.append(node('bdi','',known.get(m.participantId)||clean(m.displayName)),node('div','',m.message))
 stream.append(row)
 }
 if(follow)stream.scrollTop=stream.scrollHeight
 }

const pollBox=panels[8].children[1],pollStatus=node('small'),pollBody=node('div')
 pollBox.classList.add('meet-survey')
 pollBox.append(pollBody,pollStatus)
 pollStatus.setAttribute('role','status')
 pollBox.onkeydown=pollBox.onkeyup=e=>e.stopPropagation()
 let lastPoll='',lastCount=-1,pollBusy=false,pollDraft=false
 function composePoll(){
 pollDraft=true
 pollBody.replaceChildren()
 const question=node('textarea')
 question.placeholder=t('سؤال تشریحی','Written question');question.maxLength=400;question.rows=3
 const start=button(t('انتشار سؤال','Publish question'),()=>{
 if(!question.value.trim()){pollStatus.textContent=t('سؤال را وارد کنید','Enter a question');return}
 surveyRequest('poll-start',{question:question.value.trim(),kind:'text',options:[]})
 })
 start.className='meet-primary'
 pollBody.append(question,start)
 }
 const pollTabs=node('div','meet-tabs'),pollSlot=node('div','meet-poll-slot')
 let written=false,requestedPoll=false
 const choicesTab=button(t('گزینه‌ای','Choices'),()=>openPolls(false))
 const writtenTab=button(t('تشریحی','Written'),()=>openPolls(true))
 pollTabs.append(choicesTab,writtenTab)
 pollBox.prepend(pollTabs,pollSlot)
 function pollMode(text){
 written=text
 choicesTab.setAttribute('aria-pressed',String(!text))
 writtenTab.setAttribute('aria-pressed',String(text))
 pollSlot.hidden=text;pollStatus.hidden=pollBody.hidden=!text
 }
 function openPolls(text=false){
 if(blocked(8))return
 if(panels[8].hidden)openPanel(8)
 pollMode(text)
 if(text){
 requestedPoll=false
 if(store.getState()['features/chat']?.focusedTab==='polls-tab')store.dispatch({type:'CLOSE_CHAT'})
 surveyRequest()
 }else{
 requestedPoll=true
 store.dispatch({type:'OPEN_CHAT',tabId:'polls-tab'})
 store.dispatch({type:'SET_FOCUSED_TAB',tabId:'polls-tab'})
 dock()
 }
 }
 pollMode(false)
 function showPoll(data){
 if(!data||data.kind!=='text'){
 if(!lastPoll&&(pollDraft||pollBody.childNodes.length))return
 lastPoll='';lastCount=-1
 if(presenting)composePoll()
 else pollBody.replaceChildren(node('small','',t('نظرسنجی فعالی وجود ندارد','No active poll')))
 return
 }
 const fresh=data.key!==lastPoll
 if(!fresh&&pollDraft)return
 if(fresh||lastCount<0||data.closed!==pollBody.classList.contains('closed')){
 pollDraft=false;lastPoll=data.key
 if(fresh&&!data.closed&&data.kind==='text')openPolls(true)
 pollBody.classList.toggle('closed',data.closed)
 pollBody.replaceChildren(node('b','',data.question))
 const fields=node('div','meet-vote')
 if(data.kind==='text'){
 const answer=node('textarea');answer.maxLength=1000;answer.rows=3
 answer.placeholder=t('پاسخ شما، فقط برای میزبان و ارائه‌دهنده','Only hosts and presenters see your answer')
 answer.value=data.answer||'';answer.disabled=data.closed;fields.append(answer)
 }else data.options.forEach((label,i)=>{
 const line=node('label'),input=node('input')
 input.type=data.kind==='single'?'radio':'checkbox';input.name='meetVote';input.value=String(i)
 input.checked=data.answer?.includes(i)||false;input.disabled=data.closed
 line.append(input,node('bdi','',label),node('small'));fields.append(line)
 })
 pollBody.append(fields)
 if(!data.closed){
 const vote=button(data.answer?t('تغییر پاسخ','Update answer'):t('ثبت پاسخ','Submit'),()=>{
 const answer=data.kind==='text'?fields.firstChild.value.trim():[...fields.querySelectorAll(':checked')].map(x=>Number(x.value))
 if(!answer.length){pollStatus.textContent=t('پاسخ را وارد کنید','Add your answer');return}
 surveyRequest('poll-vote',{key:data.key,answer})
 })
 vote.className='meet-primary';pollBody.append(vote)
 }
 pollBody.append(node('small','meet-total'),node('div','meet-responses'))
 if(presenting)pollBody.append(data.closed?button(t('نظرسنجی جدید','New poll'),composePoll):button(t('پایان نظرسنجی','End poll'),()=>surveyRequest('poll-close',{key:data.key})))
 }
 lastCount=data.count
 pollBody.querySelector('.meet-total').textContent=(data.closed?t('پایان‌یافته · ','Closed · '):'')+number(data.count)+t(' پاسخ',' responses')
 pollBody.querySelectorAll('label small').forEach((el,i)=>el.textContent=data.totals?number(data.totals[i]):'')
 if(data.responses)pollBody.querySelector('.meet-responses').replaceChildren(...data.responses.map(x=>node('p','',x)))
 }
 async function surveyRequest(cmd='poll-read',args={}){
 if(disposed||blocked(8))return
 if(!ticket.access){pollStatus.textContent=t('برای نظرسنجی دوباره وارد اتاق شوید.','Rejoin to use polls.');return}
 if(pollBusy){if(cmd!=='poll-read')pollBusy.then(()=>surveyRequest(cmd,args));return}
 pollBusy=(async()=>{
 try{
 const data=await rpc(cmd,args)
 if(disposed)return
 if(cmd!=='poll-read'){pollDraft=false;lastCount=-1;pollStatus.textContent=cmd==='poll-vote'?t('پاسخ ثبت شد','Answer saved'):''}
 else if(pollStatus.dataset.error){pollStatus.textContent='';delete pollStatus.dataset.error}
 showPoll(data)
 }catch(e){pollStatus.dataset.error='true';pollStatus.textContent=e.status===403?t('برای پاسخ تشریحی دوباره وارد اتاق شوید.','Rejoin to use written responses.'):t('ارتباط با سرویس پاسخ تشریحی برقرار نشد.','Written responses unavailable.')}
 })()
 await pollBusy;pollBusy=false
 }
 const rightsTimer=ticket.access?setInterval(readRights,1800):null
 readRights()
 const pollTimer=ticket.access&&!blocked(8)?setInterval(surveyRequest,3000):null
 surveyRequest()
 const reset=button(t('بازنشانی چیدمان','Reset layout'),()=>{delete prefs[savedKey];menu.hidden=true;render();publishLayout()})
 reset.hidden=!host
 const theme=button(t('تغییر تم','Switch theme'),()=>{prefs.light=!prefs.light;page.classList.toggle('meet-light',!!prefs.light);window.meetBrand?.(!!prefs.light);save();menu.hidden=true})
 if(!blocked(0))menu.append(button(t('مدیریت کاربران','Manage users'),()=>{menu.hidden=true;store.dispatch({type:'PARTICIPANTS_PANE_OPEN'})}))
 menu.append(advanced,node('strong','meet-menu-label',t('چیدمان و ظاهر','Layout and theme')),reset,theme)
 const outside=e=>{if(!chatMenu.contains(e.target)&&!chatOptions.contains(e.target))chatMenu.hidden=true;if(!classMenu.contains(e.target)&&!classButton.contains(e.target)&&e.target!==title)classMenu.hidden=true;if(!deviceMenu.contains(e.target)&&!deviceAnchor?.contains(e.target))deviceMenu.hidden=true;if(!reactionList.contains(e.target)&&!react.contains(e.target))reactionList.hidden=true;if(!soundMenu.contains(e.target)&&!soundArrow.contains(e.target))soundMenu.hidden=true;if(!menu.contains(e.target)&&!more.contains(e.target))menu.hidden=true;if(!context.contains(e.target))context.hidden=true}
 document.addEventListener('pointerdown',outside)
 function place(k){
 const p=panels[k]
 if(boxes[k])temporaryPanels.delete(k)
 const b=boxes[k]||temporaryPanels.get(k)
 if(temporaryPanels.has(k))p.style.zIndex=String(z+1)
 if(k===5){p.hidden=true;return}
 p.hidden=(zoom>=0?k!==zoom:!b)||blocked(k)
 if(b)for(const [i,key] of ['left','top','width','height'].entries())p.style[key]=b[i]+'%'
 if(k===1||k===7)fit();if((k===3||k===8)&&store.getState()['features/chat']?.isOpen)dock()
 }
 function dock(){
 const panel=document.getElementById('sideToolbarContainer')
 const k=store.getState()['features/chat']?.focusedTab==='polls-tab'?8:3
 if(!panel||panels[k].hidden)return
 const el=k===8?pollSlot:panels[k].children[1],b=page.contains(panel)?bounds(el):el.getBoundingClientRect()
 panel.classList.toggle('meet-polls-only',k===8)
 Object.assign(panel.style,{position:'fixed',left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',zIndex:140})
 }
 function fit(){
 document.querySelectorAll('.meet-dropdown').forEach(alignPanel)
 if(store.getState()['features/chat']?.isOpen)dock()
 const anchorButton=more
 page.style.setProperty('--controls-start',(en?head.clientWidth-anchorButton.offsetLeft:anchorButton.offsetLeft+anchorButton.offsetWidth)+10+'px')
 const space=page.querySelector('#videospace')
 if(!space||!root.isConnected)return
 page.classList.toggle('meet-special',previousSpecial&&!panels[nativeSlot].hidden)
 const b=bounds(panels[nativeSlot].children[1]),p=bounds(page)
 const board=previousSpecial&&nativeSlot===7&&!panels[7].hidden
 page.classList.toggle('meet-board',board)
 if(!board)boardTools.hidden=true
 if(!p.width||!p.height)return
 if(board){
 page.style.setProperty('--board-w',b.width+'px')
 page.style.setProperty('--board-h',b.height+'px')
 page.style.setProperty('--board-x',(b.left-p.left)+'px')
 page.style.setProperty('--board-y',(b.top-p.top)+'px')
 }
 const ratio=Math.min(b.width/p.width,b.height/p.height)
 const x=b.left-p.left+(b.width-p.width*ratio)/2,y=b.top-p.top+(b.height-p.height*ratio)/2
 page.style.setProperty('--meet-transform','translate('+x+'px,'+y+'px) scale('+ratio+')')
 page.style.setProperty('--meet-layer',String(Number(panels[nativeSlot].style.zIndex||2)+1))
 }
 function render(){
 savedKey='layout-'+picker.selectedIndex
 boxes=structuredClone(prefs[savedKey]||presets[picker.selectedIndex]||Array(10).fill(null))
 if(!written&&!store.getState()['features/chat']?.isOpen)boxes[8]=null
 panels.forEach((p,k)=>{p.style.zIndex=k===1?'2':'4';place(k)})
 if(!host&&sharedLayout){boxes=structuredClone(sharedLayout.boxes);panels.forEach((p,k)=>{p.style.zIndex=sharedLayout.order[k];place(k)})}
 if(host)save()
 fit()
 }
 picker.onchange=()=>{if(host){render();publishLayout()}}
 page.append(root);page.classList.add('meet-live');page.classList.toggle('meet-light',!!prefs.light);window.meetBrand?.(!!prefs.light)
 render()
 const observer=new ResizeObserver(fit)
 observer.observe(page);observer.observe(stage);observer.observe(picker);observer.observe(chat);observer.observe(groups);observer.observe(boardBox);observer.observe(pollBox);observer.observe(pollSlot)
 let pageFrame
 const scrollObserver=new ResizeObserver(()=>{
 cancelAnimationFrame(pageFrame)
 pageFrame=requestAnimationFrame(()=>{sizePaper();syncScroll()})
 })
 scrollObserver.observe(pages)
const face='<circle cx="12" cy="12" r="10"/>'
 const thumb='<path fill="none" d="M3 10h4v11H3z"/><path d="M7 11c4-2 5-5 5-9 4 0 4 4 3 7h5q2 0 1 4l-2 7q0 1-3 1H7Z"/>'
 const reactions=[
 ['like',t('موافق','Agree'),'<g class="agree">'+thumb+'</g>'],
 ['dislike',t('مخالف','Disagree'),'<g class="disagree" transform="rotate(180 12 12)">'+thumb+'</g>'],
 ['heart',t('قلب','Heart'),'<path fill="currentColor" d="M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5Z"/>'],
 ['laugh',t('خنده','Laugh'),face+'<path d="m7 7 3 2-3 1m10-3-3 2 3 1M6 13h12q-6 11-12 0Z"/>'],
 ['thanks',t('سپاس','Thanks'),'<path d="M12 16V4q-2-5-3 2l-2 7-5 5 4 4 6-6 6 6 4-4-5-5-2-7q-1-7-3-2M5 15l4 4m10-4-4 4"/>'],
 ['angry',t('عصبانی','Angry'),face+'<path d="m6 8 4 2m8-2-4 2m-5 1v1m6-1v1m-7 5q4-4 8 0"/>'],
 ['think',t('در فکر','Thinking'),'<path d="M3 14A9.5 9.5 0 1 1 14 21M6 8l4-1m4 2h4M9 10v1m7 1v1m-6 1 4 1M4 21v-5q2-2 3 2l7-1q2 1 0 2l-6 3"/>'],
 ['surprise',t('تعجب','Surprised'),face+'<path d="M8 8v2m8-2v2"/><ellipse cx="12" cy="16" rx="2.5" ry="3"/>'],
 ['fire',t('آتش','Fire'),'<path d="M12 22Q1 20 6 9l2 3Q9 5 14 2q-1 5 3 9l1-3q7 12-6 14Zm0 0q-5-1 0-9 6 8 0 9Z"/>'],
 ['party',t('جشن','Celebrate'),'<path d="M2 22 7 8l9 9Zm3-8 5 5m1-12q3-2 0-5m5 10q3-3 6 0m-8-3 5-5M4 5h.1M20 18h.1M17 2h.1"/>']
 ]
 const reactionOf=p=>profile(p)?.reaction||''
 const svg=(path)=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>'
 const arrow='<path d="m6 9 6 6 6-6"/>'
 function tool(label,path,run){
 const b=button('',run)
 b.title=label;b.setAttribute('aria-label',label);b.innerHTML=svg(path)
 return b
 }
 const reactionList=node('div','meet-reactions'),soundMenu=node('div','meet-sound-menu')
 reactionList.hidden=soundMenu.hidden=true
 function popup(panel,trigger){
 const open=panel.hidden
 hideMenus()
 panel.hidden=!open
 if(open)panel.style.left=Math.max(4,Math.min(head.clientWidth-panel.offsetWidth-4,trigger.offsetLeft-12))+'px'
 }
 const react=tool(t('واکنش‌ها','Reactions'),arrow,()=>popup(reactionList,react))
 const hand=tool(t('بالا بردن دست','Raise hand'),'<path d="M7 13V5a1.5 1.5 0 0 1 3 0v6V3a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v9a7 7 0 0 1-12 5l-5-7q0-3 3-2z"/>',()=>{
 const raised=store.getState()['features/base/participants']?.local?.raisedHandTimestamp
 store.dispatch({type:'LOCAL_PARTICIPANT_RAISE_HAND',raisedHandTimestamp:raised?0:Date.now()})
 reactionList.hidden=true
 })
 const deviceMenu=node('div','meet-sound-menu meet-devices')
 deviceMenu.hidden=true
 const peerGain=new Map(),sinks=new WeakMap()
 let sink='',deviceKind='',deviceAnchor
 function soundOwner(el){
 const id=el.closest('[id^="participant_"]')?.id?.slice(12)
 if(id)return id
 const track=(store.getState()['features/base/tracks']||[]).find(x=>!x.local&&x.mediaType==='audio'&&x.jitsiTrack&&(x.jitsiTrack.containers?.includes?.(el)||el.srcObject&&x.jitsiTrack.getOriginalStream?.()===el.srcObject))
 return track?.participantId
 }
 function route(el){
 if(!el.setSinkId||sinks.get(el)===sink||!sink&&!sinks.has(el))return
 sinks.set(el,sink)
 el.setSinkId(sink).catch(()=>{sinks.delete(el)})
 }
 async function chooseDevice(kind,id){
 const app=window.APP.conference
 if(kind==='audioinput')await app.onAudioDeviceChanged(id)
 else if(kind==='videoinput')await app.onVideoDeviceChanged(id)
 else{
 const devices=window.JitsiMeetJS?.mediaDevices
 if(devices?.setAudioOutputDevice)await devices.setAudioOutputDevice(id)
 else if(HTMLMediaElement.prototype.setSinkId)await new Audio().setSinkId(id)
 else throw Error()
 sink=id
 for(const el of document.querySelectorAll('audio,video'))route(el)
 }
 }
 function deviceSelect(box,kind){
 const select=node('select'),label=kind==='audioinput'?t('میکروفون','Microphone'):kind==='videoinput'?t('دوربین','Camera'):t('بلندگو','Speaker')
 select.setAttribute('aria-label',label)
 select.add(new Option(t('در حال دریافت دستگاه‌ها…','Loading devices…'),''))
 box.append(node('strong','',label),select)
 const unsupported=kind==='audiooutput'&&!HTMLMediaElement.prototype.setSinkId&&!window.JitsiMeetJS?.mediaDevices?.setAudioOutputDevice
 async function list(){
 try{
 const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind===kind&&d.deviceId)
 select.replaceChildren()
 select.add(new Option(unsupported?t('انتخاب از تنظیمات سیستم','Use system settings'):t('پیش‌فرض سیستم','System default'),'default'))
 select.disabled=unsupported
 if(unsupported)return
 for(const d of devices)if(d.deviceId!=='default')select.add(new Option(d.label||label+' '+number(select.length),d.deviceId))
 const selected=kind==='audiooutput'?sink||window.JitsiMeetJS?.mediaDevices?.getAudioOutputDevice?.():conf.getLocalTracks?.()?.find(x=>x.getType?.()===kind.slice(0,-5)&&x.getVideoType?.()!=='desktop')?.getDeviceId?.()
 if([...select.options].some(o=>o.value===selected))select.value=selected
 if(!devices.length&&kind!=='audiooutput')box.append(node('small','',t('برای دیدن دستگاه‌ها دسترسی مرورگر را فعال کنید.','Allow device access in your browser.')))
 }catch{select.replaceChildren(new Option(t('دستگاه در دسترس نیست','Devices unavailable'),''));select.disabled=true}
 }
 select.onchange=async()=>{
 select.disabled=true
 try{await chooseDevice(kind,select.value)}
 catch{notice(t('تغییر دستگاه ممکن نشد. مجوز مرورگر را بررسی کنید.','Could not switch device. Check browser permissions.'));list()}
 finally{select.disabled=false}
 }
 list()
 if(kind==='audiooutput'&&navigator.mediaDevices?.selectAudioOutput)box.append(button(t('انتخاب خروجی دیگر','Choose another output'),async()=>{
 try{const d=await navigator.mediaDevices.selectAudioOutput();await chooseDevice(kind,d.deviceId);list()}catch(e){if(e.name!=='NotAllowedError')notice(t('خروجی در دسترس نیست','Output unavailable'))}
 }))
 }
 function nativePreferences(tab){
 hideMenus()
 const wanted=typeof tab==='string'?tab:''
 let tries=0,clicked=false
 const findTab=()=>document.getElementById('dialogtab-button-'+wanted+'_tab')
 const tick=()=>{
 if(disposed||++tries>55){clearInterval(timer);if(!disposed)notice(t('تنظیمات در دسترس نیست','Settings unavailable'));return}
 const targetTab=wanted&&findTab()
 if(targetTab){clearInterval(timer);targetTab.click();return}
 if(clicked){
 if(!wanted&&document.querySelector('.settings-dialog,[id^="dialogtab-button-"]'))clearInterval(timer)
 return
 }
 const items=[...document.querySelectorAll('#overflow-context-menu [role=button],#overflow-context-menu [role=menuitem],#overflow-context-menu button,.popover-content .overflow-menu-item')]
 const target=items.find(el=>[el.ariaLabel,el.textContent,...Array.from(el.querySelectorAll('span'),s=>s.textContent)].some(v=>/^(settings|تنظیمات)$/i.test(v?.trim()||''))&&!/quality|کیفیت/i.test(el.textContent))
 if(target){clicked=true;target.click()}
 }
 const timer=setInterval(tick,60)
 if(!findTab())advanced.click()
 }
 function openDevices(kind,b){
 if(deviceKind===kind&&!deviceMenu.hidden){deviceMenu.hidden=true;return}
 hideMenus();deviceMenu.replaceChildren();deviceKind=kind;deviceAnchor=b
 deviceSelect(deviceMenu,kind+'input')
 const audio=kind==='audio'
 deviceMenu.append(button(audio?t('تنظیمات پیشرفته میکروفون','Advanced microphone settings'):t('تنظیمات پیشرفته ویدیو','Advanced video settings'),()=>nativePreferences(kind)))
 if(audio&&host&&hadRooms)deviceMenu.append(button(sender?announce.textContent:t('اعلام همگانی به همهٔ اتاق‌ها','Broadcast to all rooms'),broadcast))
 if(!audio)deviceMenu.append(button(t('پس‌زمینه‌های مجازی','Virtual backgrounds'),()=>nativePreferences('virtual-background')))
 popup(deviceMenu,b)
 }
 function openSound(){
 if(!soundMenu.hidden){soundMenu.hidden=true;return}
 hideMenus()
 soundMenu.replaceChildren(node('strong','',t('صدای جلسه','Room volume')),gain)
 deviceSelect(soundMenu,'audiooutput')
 soundMenu.append(button(t('آزمایش صدا','Test speaker'),async()=>{
 try{
 const ctx=new AudioContext()
 if(sink&&ctx.setSinkId)await ctx.setSinkId(sink)
 const osc=ctx.createOscillator(),amp=ctx.createGain()
 amp.gain.value=.04;osc.connect(amp);amp.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.35);osc.onended=()=>ctx.close()
 }catch{notice(t('آزمایش صدا ممکن نیست','Test unavailable'))}
 }))
 for(const p of roster.filter(p=>!p.local)){
 const range=node('input');range.type='range';range.value=String(peerGain.get(p.id)??100)
 range.setAttribute('aria-label',who(p))
 range.oninput=()=>{if(range.value==='100')peerGain.delete(p.id);else peerGain.set(p.id,Number(range.value));syncSound()}
 soundMenu.append(node('bdi','',who(p)),range)
 }
 soundMenu.append(button(t('تنظیمات پیشرفته صدا','Advanced audio settings'),()=>nativePreferences('audio')))
 popup(soundMenu,soundArrow)
 }

 function toggleDevice(kind){
 if(!mine(kind)){notice(t('برای این کار به اجازه میزبان نیاز دارید','Host permission required'));return}
 const group=page.querySelector('#new-toolbox #'+kind+'-settings-button')?.closest('.settings-button-container')
 const control=group?.querySelector('.toolbox-button:not(.settings-button-small-icon *)')
 if(control){control.click();return}
 const app=window.APP.conference
 if(kind==='audio')app.toggleAudioMuted()
 else app.toggleVideoMuted(true,true)
 }
 const mic=tool(t('میکروفون','Microphone'),'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v5m-3 0h6"/>',()=>toggleDevice('audio'))
 const cam=tool(t('دوربین','Camera'),'<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 10 7-4v12l-7-4"/>',()=>toggleDevice('video'))
 const micArrow=tool(t('تنظیمات میکروفون','Microphone settings'),arrow,()=>openDevices('audio',micArrow))
 const camArrow=tool(t('تنظیمات دوربین','Camera settings'),arrow,()=>openDevices('video',camArrow))
 for(const [b,a] of [[mic,micArrow],[cam,camArrow],[hand,react]])b.oncontextmenu=e=>{e.preventDefault();a.click()}
 const speaker=tool(t('قطع صدای جلسه','Mute room audio'),'<path d="M2 9h5l5-5v16l-5-5H2z"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',()=>{silent=!silent;syncSound()})
 const soundArrow=tool(t('تنظیمات صدا','Sound settings'),arrow,openSound)
 const gain=node('input')
 gain.type='range';gain.min=0;gain.max=100;gain.value=100;gain.setAttribute('aria-label',t('صدای جلسه','Room volume'))
 let receiver,playGain
 let silent=false
 const outputs=new Map()
 function syncSound(){
 if(typeof playGain!=='undefined'&&playGain)syncVoiceVolume()
 const muted=silent||!Number(gain.value)
 speaker.classList.toggle('off',muted)
 speaker.title=muted?t('وصل صدای جلسه','Unmute room'):t('قطع صدای جلسه','Mute room')
 speaker.setAttribute('aria-label',speaker.title)
 if(!muted&&gain.value==='100'&&!outputs.size&&!sink&&!peerGain.size)return
 for(const el of document.querySelectorAll('audio,video')){
 if(el.tagName==='VIDEO'&&el!==media&&!el.srcObject?.getAudioTracks?.().length)continue
 if(el.closest('.meet-user,.meet-tile,.meet-share,.premeeting-screen'))continue
 route(el)
 const personal=peerGain.get(soundOwner(el))??100
 if(!outputs.has(el))outputs.set(el,{volume:el.volume,muted:el.muted})
 const old=outputs.get(el)
 if(!muted&&gain.value==='100'&&personal===100){el.volume=old.volume;el.muted=old.muted;outputs.delete(el);continue}
 el.muted=muted||old.muted
 const v=old.volume*Number(gain.value)*personal/10000
 if(Math.abs(el.volume-v)>.001)el.volume=v
 }
 for(const el of outputs.keys())if(!el.isConnected)outputs.delete(el)
 }
 gain.oninput=()=>{silent=false;syncSound()}
 speaker.onclick=()=>{if(gain.value==='0'){gain.value=100;silent=false}else silent=!silent;syncSound()}
 speaker.oncontextmenu=e=>{e.preventDefault();soundArrow.click()}
 const soundObserver=new MutationObserver(()=>{if(silent||gain.value!=='100'||sink||peerGain.size)syncSound()})
 soundObserver.observe(document.body,{subtree:true,childList:true})
 function paintToolbar(state,tracks){
 syncSound()
 for(const [b,kind] of [[mic,'audio'],[cam,'video']]){
 const on=tracks.some(x=>x.local&&x.mediaType===kind&&x.videoType!=='desktop'&&!x.muted&&!x.jitsiTrack?.isMuted?.())
 b.classList.toggle('off',!on)
 b.setAttribute('aria-pressed',String(on))
 b.title=kind==='audio'?(on?t('خاموش کردن میکروفون','Mute microphone'):t('روشن کردن میکروفون','Unmute microphone')):(on?t('خاموش کردن دوربین','Stop camera'):t('روشن کردن دوربین','Start camera'))
 b.setAttribute('aria-label',b.title)
 }
 const raised=!!state['features/base/participants']?.local?.raisedHandTimestamp
 hand.title=raised?t('پایین آوردن دست','Lower hand'):t('بالا بردن دست','Raise hand')
 hand.setAttribute('aria-label',hand.title);hand.setAttribute('aria-pressed',String(raised))
 }
 const lockedPath='<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
 const unlockedPath='<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0"/>'
 let reactionState=''
 async function changeReaction(cmd,args){
 if(reactionList.inert)return
 reactionList.inert=true
 try{applyRights(await rpc(cmd,args));if(cmd==='reaction')reactionList.hidden=true}
 catch{notice(t('تغییر واکنش انجام نشد','Could not update reaction'));readRights()}
 finally{reactionList.inert=false}
 }
 function paintReactions(){
 const selected=policy.members[policy.self]?.reaction||''
 const counts=new Map()
 for(const p of roster){
 const key=reactionOf(p)
 if(key)counts.set(key,(counts.get(key)||0)+1)
 }
 const signature=JSON.stringify([policy.locked,selected,host])
 if(signature===reactionState){
 for(const el of reactionList.querySelectorAll('.meet-reaction-count')){
 const value=number(counts.get(el.dataset.key)||0)
 if(el.textContent!==value)el.textContent=value
 }
 return
 }

 reactionState=signature;reactionList.replaceChildren()
 for(const [key,label,path] of reactions){
 const locked=policy.locked?.includes(key)
 const row=node('div','meet-react-row')
 const b=button('',()=>changeReaction('reaction',{key:selected===key?'':key}))
 b.disabled=!!locked;b.setAttribute('aria-pressed',String(selected===key))
 b.append(statusIcon('reaction',label,path),node('bdi','',label))
 row.append(b)
 if(host){
 const lock=tool((locked?t('باز کردن قفل ','Unlock '):t('قفل کردن ','Lock '))+label,locked?lockedPath:unlockedPath,()=>changeReaction('reaction-lock',{key,locked:!locked}))
 lock.className='meet-lock';lock.setAttribute('aria-pressed',String(!!locked));row.prepend(lock)
 }
 const total=node('span','meet-reaction-count',number(counts.get(key)||0))
 total.dataset.key=key;row.append(total)
 reactionList.append(row)
 }
 reactionList.append(button(t('حذف واکنش','Clear reaction'),()=>changeReaction('reaction',{key:''})))
 }
 paintReactions()
 const logo=node('span','meet-logo')
 logo.setAttribute('role','img');logo.setAttribute('aria-label',t('دیدار ابری','Didar Abri'))
 logo.title=t('دیدار ابری','Didar Abri')
 more.innerHTML=svg([5,12,19].flatMap(x=>[5,12,19].map(y=>'<circle cx="'+x+'" cy="'+y+'" r="1.4" fill="currentColor"/>')).join(''))
 more.className='meet-grid-menu'
 for(const a of [soundArrow,micArrow,camArrow,react])a.className='meet-arrow'
 for(const b of [speaker,mic,cam,hand])b.className='meet-device'
 for(const [key,b,a] of [['microphone',mic,micArrow],['camera',cam,camArrow],['raisehand',hand,react]])b.hidden=a.hidden=!allowed(key)
 const classMenu=node('div','meet-menu meet-class-menu')
 classMenu.hidden=true
 const classButton=tool(t('مدیریت اتاق','Room menu'),arrow,()=>popup(classMenu,classButton))
 classButton.className='meet-arrow'
 title.onclick=()=>classButton.click()
 title.tabIndex=0;title.setAttribute('role','button')
 title.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();classButton.click()}}
 function hideMenus(){
 for(const el of [classMenu,menu,deviceMenu,reactionList,soundMenu,utility])el.hidden=true
 }
 const modal=node('dialog','meet-dialog'),body=node('div','meet-modal-body'),modalTitle=node('strong')
 const closeModal=button('×',()=>modal.close())
 closeModal.title=t('بستن','Close')
 const caption=node('div','meet-modal-caption')
 caption.append(modalTitle,closeModal);modal.append(caption,body);root.append(modal)
 let viewKey='',viewTimer,viewVersion=0
 modal.onclose=()=>{viewVersion++;clearInterval(viewTimer);viewKey=''}
 modal.onkeydown=modal.onkeyup=e=>e.stopPropagation()
 function showDialog(label){
 hideMenus();clearInterval(viewTimer);viewVersion++;viewKey=''
 modalTitle.textContent=label;body.replaceChildren()
 if(!modal.open)modal.showModal()
 }
 function action(label,run){const b=button(label,run);b.className='meet-primary';return b}
 const draftKey=cacheKey+'.ending'
 let endingSent=false,finished=false
 const leftEvent=window.JitsiMeetJS?.events?.conference?.CONFERENCE_LEFT||'conference.left'
 function readEnding(){
 if(!changingRoom&&!endingSent&&!finished&&ticket.access)rpc('ending-read').then(showEnding).catch(()=>{})
 }
 conf.on?.(leftEvent,readEnding)
 function showEnding(data){
 if(!data?.message||finished)return
 finished=true
 const layer=node('dialog','meet-dialog meet-finished')
 layer.dir=root.dir;layer.classList.toggle('light',page.classList.contains('meet-light'))
 const text=node('p','',data.message);text.dir='auto'
 layer.append(node('strong','',t('جلسه به پایان رسید','Session ended')),text)
 if(data.url)layer.append(linkTo(data.url,t('باز کردن پیوند میزبان','Open host link')+' · '+new URL(data.url).host))
 layer.append(button(t('بستن','Close'),()=>{layer.close();layer.remove()}))
 document.body.append(layer);layer.showModal()
 }
 function endDialog(){
 if(!mayEnd())return
 showDialog(endLabel)
 const message=node('textarea'),url=node('input'),check=node('input'),row=node('label'),error=node('small')
 message.maxLength=1000;message.rows=4;message.dir='auto';message.value=t('جلسه به پایان رسید. از همراهی شما متشکریم.','The session has ended. Thank you for joining.')
 try{const saved=JSON.parse(localStorage.getItem(draftKey));if(saved){message.value=saved.message;url.value=saved.url}}catch{}
 url.type='url';url.dir='ltr';url.placeholder='https://';url.maxLength=2048
 check.type='checkbox';check.checked=!!url.value;url.hidden=!check.checked;check.onchange=()=>url.hidden=!check.checked
 row.append(check,document.createTextNode(t('نمایش پیوند پس از پایان جلسه','Show a link after the session')))
 const values=()=>({message:message.value.trim(),url:check.checked?url.value.trim():''})
 const valid=()=>{if(!message.value.trim()||check.checked&&(!url.validity.valid||!/^https:\/\//i.test(url.value))){error.textContent=t('پیام و پیوند HTTPS را بررسی کنید.','Check the message and HTTPS link.');return false}return true}
 const saveMessage=button(t('ذخیره پیام','Save message'),()=>{if(valid()){localStorage.setItem(draftKey,JSON.stringify(values()));error.textContent=t('روی این دستگاه ذخیره شد.','Saved on this device.')}})
 const now=action(t('پایان برای همه','End now'),async()=>{
 if(!valid()||!mayEnd())return
 now.disabled=true
 try{
 clearTimeout(layoutTimer)
 while(posting)await new Promise(done=>setTimeout(done,40))
 if(layoutPending)await sendLayout()
 while(noteSaving)await new Promise(done=>setTimeout(done,35))
 await saveMemo()
 if(noteDirty)throw Error('Unsaved note')
 const payload=await rpc('ending',values())
 endingSent=true
 await conf.end()
 modal.close();showEnding(payload)
 }catch{
 endingSent=false
 await rpc('ending',{cancel:true}).catch(()=>{})
 error.textContent=t('پایان جلسه انجام نشد.','Could not end the session.');now.disabled=false
 }
 })
 body.append(node('p','',t('همهٔ کاربران از اتاق خارج می‌شوند.','All attendees will leave the room.')),node('strong','',t('پیام برای کاربران','Message for attendees')),message,row,url,error,saveMessage,now)
 }
 function linkTo(url,label){
 const a=node('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a
 }
 const labels={team:t('فضای میزبان و ارائه‌دهنده','Host & presenter area'),layouts:t('چیدمان‌ها','Layouts'),access:t('مدیریت ورود و دسترسی','Access & entry'),roles:t('تغییر نقش','Change role'),info:t('اطلاعات جلسه','Meeting information'),links:t('پیوندها','Web links'),qa:t('پرسش و پاسخ','Q & A'),files:t('فایل‌ها','Files'),stats:t('مشارکت کاربران','Engagement dashboard'),phone:t('تماس تلفنی و تصویری','Video telephony')}
 function localView(key){
 showDialog(labels[key])
 if(key==='layouts'){
 const existing=new Map()
 const open=async snapshot=>{
 if(!host)return
 clearTimeout(layoutTimer)
 while(posting)await new Promise(done=>setTimeout(done,35))
 if(layoutPending)await sendLayout()
 const mode=snapshot.mode
 ensureLayout(mode,snapshot.title)
 picker.selectedIndex=mode;savedKey='layout-'+mode
 boxes=structuredClone(snapshot.boxes)
 temporaryPanels.clear()
 panels.forEach((p,k)=>{p.style.zIndex=snapshot.order?.[k]??2;place(k)})
 save();publishLayout();modal.close()
 }
 const options=node('div','meet-resource-list')
 const create=action(t('افزودن چیدمان','Add layout'),async()=>{
 const title=prompt(t('نام چیدمان جدید','New layout name'))?.trim()
 if(!title)return
 try{await open(await rpc('layout-add',{title}))}
 catch{notice(t('نام تکراری است یا چیدمان ساخته نشد.','Use a unique layout name.'))}
 })
 body.append(options)
 if(!scope)body.append(create)
 function fill(){
 options.replaceChildren()
 const entries=new Map(modes.map((name,mode)=>[mode,{mode,title:name,boxes:presets[mode]}]))
 for(const [mode,value] of existing)entries.set(mode,value)
 for(const [i,value] of entries){
 const label=modes[i]||value.title||picker.options[i]?.textContent
 options.append(button((picker.selectedIndex===i?'✓ ':'')+label,()=>open(value)))
 }
 }
 fill()
 if(!scope)rpc('layout-list').then(rows=>{
 for(const row of rows||[])existing.set(row.mode,row)
 if(sharedLayout)existing.set(sharedLayout.mode,sharedLayout)
 fill()
 }).catch(()=>notice(t('بارگذاری چیدمان‌ها ناموفق بود','Could not load layouts')))
 body.append(button(reset.textContent,()=>{reset.click();modal.close()}))
 }else if(key==='roles'){
 for(const p of roster.filter(x=>!x.local&&role(x)!==0)){
 const row=button(who(p)+' · '+(role(p)===1?t('ارائه‌دهنده','Presenter'):t('شرکت‌کننده','Participant')),()=>{
 modal.close();openPanel(0);accessMenu({preventDefault(){},clientX:0,clientY:0},p,userRows.get(p.id)||classButton)
 });body.append(row)
 }
 if(!body.children.length)body.append(node('small','',t('کاربری برای تغییر نقش نیست.','No eligible attendees.')))
 }else if(key==='stats'){
 const update=()=>{
 const tracks=store.getState()['features/base/tracks']||[]
 const active=kind=>tracks.filter(x=>x.mediaType===kind&&!x.muted&&x.videoType!=='desktop').length
 body.replaceChildren()
 for(const [label,value] of [[names[0],roster.length],[t('دست بالا','Raised hands'),roster.filter(p=>p.raisedHandTimestamp).length],[t('میکروفون روشن','Open microphones'),active('audio')],[names[2],active('video')],[t('واکنش‌ها','Reactions'),roster.filter(reactionOf).length],[t('پیام‌های عمومی','Public messages'),(store.getState()['features/chat']?.messages||[]).filter(m=>!m.privateMessage).length]])body.append(node('p','',label+' · '+number(value)))
 }
 update();viewTimer=setInterval(update,1800)
 }else if(key==='phone'){
 if(host&&conf.isSIPCallingSupported?.()&&typeof conf.dial==='function'){
 const phone=node('input');phone.type='tel';phone.placeholder='+…';phone.dir='ltr'
 body.append(phone,action(t('تماس','Call'),async()=>{if(!/^\+?\d{5,15}$/.test(phone.value))return phone.focus();try{await conf.dial(phone.value);modal.close()}catch{body.append(node('small','',t('تماس برقرار نشد','Call failed')))}}))
 }else body.append(node('p','',t('تماس تلفنی به اتصال سرویس تلفنی سرور و دسترسی میزبان نیاز دارد.','Dial-out requires a configured phone gateway and host access.')))
 body.append(button(t('دعوت با لینک جلسه','Invite with meeting link'),()=>resourcesView('info')))
 }
 }
 async function uploadResource(file){
 if(!file)return
 const {key}=await rpc('start',{name:file.name,size:file.size,download:true})
 const headers={'X-Meet-File':key}
 for(let n=0;n<file.size;){
 const result=await rpc('chunk',file.slice(n,n+720*1024),{...headers,'X-Meet-Offset':String(n)});n=result.n
 }
 await rpc('finish',{},headers)
 }
 async function resourcesView(key){
 showDialog(labels[key]);viewKey=key
 const version=viewVersion,items=node('div','meet-resource-list'),error=node('small')
 body.append(items,error)
 let signature=''
 const failure=()=>{error.textContent=t('درخواست انجام نشد. دسترسی یا اطلاعات واردشده را بررسی کنید.','Request failed. Check permissions and input.')}
 async function load(args={}){
 try{
 const data=await rpc('resources',args)
 if(disposed||version!==viewVersion)return
 error.textContent=''
 const sig=JSON.stringify(data)
 if(signature===sig)return
 signature=sig;items.replaceChildren()
 const add=(...els)=>items.append(...els)
 if(key==='access'){
 add(button(data.locked?t('باز کردن ورود به اتاق','Unlock entry'):t('بستن ورود به اتاق','Lock entry'),()=>load({op:'entry',locked:!data.locked})),button(t('دسترسی شرکت‌کنندگان','Participant permissions'),()=>{modal.close();openPanel(0);accessMenu({preventDefault(){},clientX:0,clientY:0},null,classButton)}))
 }else if(key==='info'){
 const url=location.origin+'/class/'+data.slug.split('/').map(encodeURIComponent).join('/')
 add(node('strong','',data.title),linkTo(url,url),button(t('کپی پیوند','Copy link'),async()=>{try{await navigator.clipboard.writeText(url);error.textContent=t('کپی شد','Copied')}catch{error.textContent=url}}))
 if(host)add(button(t('تغییر عنوان این جلسه','Rename this session'),()=>{const text=prompt(labels.info,data.title);if(text?.trim())load({op:'title',text})}),linkTo('/admin',t('ویرایش تنظیمات اتاق','Edit room settings')))
 }else if(key==='files'){
 for(const f of data.files){
 add(button('↓ '+f.name,async()=>{try{const blob=await rpc('download',{key:f.key}),a=node('a');a.href=URL.createObjectURL(blob);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}catch{failure()}}))
 if(host||f.mine)add(button(t('حذف فایل','Remove file'),()=>{if(confirm(f.name))rpc('file-remove',{key:f.key}).then(()=>load()).catch(failure)}))
 }
 }else if(key==='links'){
 for(const item of data.links){
 add(linkTo(item.url,item.text+' · '+new URL(item.url).host))
 if(presenting)add(button(t('حذف','Remove'),()=>load({op:'unlink',id:item.id})))
 }
 }else{
 for(const item of key==='team'?data.team:data.questions){
 add(node('strong','',item.name),node('p','',item.text))
 if(item.answer)add(node('p','',t('پاسخ','Answer')+' · '+item.answer))
 if(key==='qa'&&presenting)add(button(t('پاسخ','Answer'),()=>{const text=prompt(t('پاسخ','Answer'),item.answer||'');if(text?.trim())load({op:'answer',id:item.id,text})}))
 }
 }
 if(!items.childElementCount)add(node('small','',t('هنوز موردی ثبت نشده','Nothing here yet')))
 }catch{failure()}
 }
 const field=node('textarea'),url=node('input')
 field.dir='auto';field.rows=2;field.maxLength=1000
 if(key==='files'&&mine('documents')){
 const upload=node('input');upload.type='file';upload.accept=file.accept
 upload.onchange=async()=>{upload.disabled=true;try{await uploadResource(upload.files[0]);await load()}catch{failure()}finally{upload.disabled=false}}
 body.append(upload)
 }
 if(key==='qa'||presenting&&['team','links'].includes(key)){
 if(key==='links'){url.type='url';url.dir='ltr';url.placeholder='https://';body.append(url);field.placeholder=t('عنوان پیوند','Link title')}
 body.append(field,action(t('ارسال','Send'),async()=>{
 await load({op:({qa:'ask',team:'team',links:'link'})[key],url:url.value,text:field.value})
 if(!error.textContent){field.value='';url.value=''}
 }))
 }
 if(!['info','access'].includes(key))viewTimer=setInterval(()=>load(),3500)
 await load()
 }

 const webPanels=new Map()
 async function updateWeb(args){
 try{const items=await rpc('web-panel',args);if(!disposed)renderWeb(items);return true}
 catch{notice(t('پیوند ذخیره نشد. نشانی، ظرفیت و مجوز را بررسی کنید.','Check URL, permissions and panel limit.'));return false}
 }
 function editWeb(panel){
 showDialog(panel?t('ویرایش پیوند','Edit link'):labels.links)
 const field=node('input'),error=node('small')
 field.type='url';field.dir='ltr';field.placeholder='https://';field.value=panel?.url||''
 const submit=button(t('نمایش در اتاق','Show in room'),async()=>{
 let url
 try{url=new URL(field.value.trim());if(url.protocol!=='https:'||url.username||url.password)throw Error()}
 catch{error.textContent=t('نشانی HTTPS معتبر وارد کنید','Enter a valid HTTPS URL');return}
 submit.disabled=true
 if(await updateWeb({op:panel?'url':'add',id:panel?.id,url:url.href}))modal.close()
 else error.textContent=t('ذخیره نشد','Could not save')
 submit.disabled=false
 })
 field.onkeydown=e=>{if(e.key==='Enter')submit.click()}
 body.append(field,error,submit);field.focus()
 }
 function webMedia(url){
 const u=new URL(url),direct=/\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a)$/i.test(u.pathname)
 if(direct){
 const v=node(/\.(mp3|wav|ogg|m4a)$/i.test(u.pathname)?'audio':'video')
 v.controls=true;v.playsInline=true;v.preload='metadata';v.src=url;return v
 }
 const frame=node('iframe')
 const video=u.hostname==='youtu.be'?u.pathname.slice(1):/^(www\.|m\.)?youtube\.com$/.test(u.hostname)?u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)/)?.[1]:null
 if(video&&/^[\w-]{11}$/.test(video))url='https://www.youtube-nocookie.com/embed/'+video
 if(/^(www\.)?vimeo\.com$/.test(u.hostname)&&/^\/\d+$/.test(u.pathname))url='https://player.vimeo.com/video'+u.pathname
 frame.title=u.hostname;frame.allowFullscreen=true
 frame.setAttribute('sandbox','allow-scripts allow-forms allow-presentation'+(new URL(url).origin===location.origin?'':' allow-same-origin'))
 frame.referrerPolicy='strict-origin';frame.src=url
 return frame
 }
 function renderWeb(items){
 for(const [id,p] of webPanels)if(!items.some(x=>x.id===id)){p.el.remove();webPanels.delete(id)}
 for(const item of items){
 const edit=host||item.owner===policy.self,move=edit||!!scope
 let p=webPanels.get(item.id)
 if(!p||p.url!==item.url||edit!==p.edit){
 p?.el.remove()
 const el=node('section','meet-panel meet-web'),bar=node('div','meet-h'),title=node('bdi','',new URL(item.url).hostname)
 const out=linkTo(item.url,'↗');out.title=t('باز کردن در تب جدید','Open in new tab')
 const expand=button('⛶',()=>el.classList.toggle('meet-zoom'))
 bar.append(title,out)
 if(edit)bar.append(button(t('ویرایش','Edit'),()=>editWeb(item)))
 bar.append(expand)
 if(edit)bar.append(button('×',()=>updateWeb({op:'remove',id:item.id})))
 el.append(bar,webMedia(item.url));desk.append(el);el.style.zIndex=++z
 p={el,edit,url:item.url};webPanels.set(item.id,p)
 p.place=b=>{p.box=b;['left','top','width','height'].forEach((key,i)=>el.style[key]=b[i]+'%')}
 if(move)for(const dir of ['','n','s','w','e','nw','ne','sw','se']){
 const grip=dir?node('div','edge '+dir+(dir.length===2?' corner':'')):bar
 if(dir)el.append(grip)
 grip.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||e.target.closest('a,button')||el.classList.contains('meet-zoom'))return
 e.preventDefault();grip.setPointerCapture(e.pointerId);p.busy=true;el.style.zIndex=++z
 const [x,y,w,h]=p.box,[u,v]=pointer(e),rect=bounds(desk)
 const limit=(n,min,max)=>Math.max(min,Math.min(max,n))
 grip.onpointermove=f=>{
 const dx=(pointer(f)[0]-u)*100/rect.width,dy=(pointer(f)[1]-v)*100/rect.height
 const l=dir.includes('w')?limit(x+dx,0,x+w-14):x,top=dir.includes('n')?limit(y+dy,0,y+h-14):y
 p.place(dir?[l,top,dir.includes('e')?limit(w+dx,14,100-x):x+w-l,dir.includes('s')?limit(h+dy,14,100-y):y+h-top]:[limit(x+dx,0,100-w),limit(y+dy,0,100-h),w,h])
 }
 grip.onlostpointercapture=async()=>{grip.onpointermove=null;await updateWeb({op:'move',id:item.id,box:p.box});p.busy=false}
 }
 }
 }
 if(!p.busy)p.place(item.box)
 }
 }
 const controlsByIndex=new Map([...menu.querySelectorAll('[data-panel]')].map(b=>[Number(b.dataset.panel),b]))
 const presentationTools=new Map([[6,'desktop'],[1,'documents'],[7,'board'],[4,'notes']])
 function canPresent(k){
 return presentationTools.has(k)&&mine(presentationTools.get(k))&&(k===1||k===4||allowed(k===6?'desktop':'whiteboard'))
 }
 const extraActions=[...menu.children].filter(b=>!b.hasAttribute('data-panel')&&!b.matches('strong:first-child'))
 function switchLanguage(lang){
 if(en===(lang==='en'))return
 en=lang==='en'
 ticket.lang=lang
 localStorage.locale=lang
 sessionStorage.setItem('meet.class.'+id,JSON.stringify(ticket))
 root.lang=lang;root.dir=en?'ltr':'rtl'
 for(const panel of [menu,reactionList,soundMenu,deviceMenu,classMenu,utility])panel.dir=root.dir
 for(const dict of [names,modes,rightsNames,labels,modesAlert]){
 for(const key of Object.keys(dict))dict[key]=translated(dict[key])
 }
 for(const entry of reactions)entry[1]=translated(entry[1])
 endLabel=translated(endLabel)
 // Update only UI labels, including detached menu controls. Never replace the
 // workspace, media nodes, user data, or the current document.
 const seenUI=new Set()
 for(const part of [root,...extraActions,...controlsByIndex.values()]){
 for(const el of [part,...part.querySelectorAll('*')]){
 if(seenUI.has(el)||el===title||el===docName||el.closest('bdi,.meet-message,.meet-user,.meet-modal-body,.meet-web,[contenteditable]')||threads.contains(el))continue
 seenUI.add(el)
 for(const attr of ['title','aria-label','placeholder','data-tip']){
 const value=el.getAttribute(attr)
 if(value&&lexicon.has(value))el.setAttribute(attr,translated(value))
 }
 if(el.matches('button,option,summary,label,strong,span,b,small,div,p')&&!el.matches('[dir=auto]')){
 for(const child of el.childNodes)if(child.nodeType===3&&lexicon.has(child.data))child.data=translated(child.data)
 }
 }
 }
 prevRoster=groupHash=reactionState=''
 hideMenus();rebuildMenus();paintReactions();paint(true)
 nativeLanguage(store,lang)
 refresh(store.getState())
 }
 function rebuildMenus(){
 classMenu.replaceChildren()
 const item=(label,fn)=>button(label,()=>{hideMenus();fn()})
 const add=(label,fn)=>classMenu.append(item(label,fn))
 add(t('تنظیمات','Preferences'),nativePreferences)
 add(t('تنظیم بلندگو و میکروفون','Speaker & microphone setup'),()=>openDevices('audio',micArrow))
 add(theme.textContent,()=>theme.click())
 add(t('زبان · English','Language · فارسی'),()=>switchLanguage(en?'fa':'en'))
 add(t('خروج از اتاق','Exit room'),()=>{if(confirm(t('فقط خودتان از اتاق خارج می‌شوید. ادامه می‌دهید؟','Leave the room without ending it for others?')))window.APP.conference.hangup()})
 const controls=controlsByIndex
 menu.replaceChildren()
 if(!host){
 menu.hidden=true
 for(const k of presentationTools.keys())if(canPresent(k)&&controls.has(k))menu.append(controls.get(k))
 if(presenting&&mine('documents'))menu.append(item(labels.links,()=>editWeb()))
 more.hidden=!menu.childElementCount
 return
 }
 function section(label,children){
 const group=node('details'),summary=node('summary','',label)
 group.append(summary,...children.filter(Boolean));menu.append(group)
 }
 const append=k=>{if(controls.has(k))menu.append(controls.get(k))}
 section(t('اشتراک‌گذاری','Share'),[...([6,1,7].map(k=>controls.get(k))),item(labels.links,()=>editWeb())])
 append(4)
 append(0);append(2);append(9);append(3)

 append(8)
 menu.append(item(labels.qa,()=>resourcesView('qa')))
 menu.append(item(labels.layouts,()=>localView('layouts')),item(labels.access,()=>resourcesView('access')),item(labels.info,()=>resourcesView('info')))
 if(!scope){append(5);menu.append(...extraActions)}else menu.append(item(t('تغییر تم','Switch theme'),()=>theme.click()))
 }

 picker.hidden=true
 const utility=node('div','meet-menu meet-utility')
 utility.hidden=true;utility.dir=root.dir
 let utilityButton
 function openUtility(b){
 const close=!utility.hidden&&utilityButton===b
 hideMenus();utilityButton=b;utility.replaceChildren()
 if(!close)popup(utility,b)
 }
 const bellShape='<path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0"/>'
 const modesAlert=[t('همهٔ اعلان‌ها','All notifications'),t('فقط قطع صدای اعلان‌ها','Silence notification sounds'),t('قطع همهٔ اعلان‌ها','Disable all notifications')]
 const bell=tool(modesAlert[0],bellShape,null)
 const priorEnabled=store.getState()['features/notifications']?.enabled!==false
 // Only affect desktop notifications constructed by this meeting tab.
 const DesktopAlert=window.Notification
 const tabAlert=DesktopAlert&&new Proxy(DesktopAlert,{
 construct(target,args){
 if(prefs.alerts!==2)return new target(args[0],{...args[1],silent:true})
 return Object.assign(new EventTarget(),{title:args[0],close(){}})
 },
 get(target,key){
 const value=Reflect.get(target,key,target)
 return key==='requestPermission'?value.bind(target):value
 }
 })
 function routeAlerts(mode){
 if(!tabAlert)return
 if(mode&&window.Notification===DesktopAlert)window.Notification=tabAlert
 if(!mode&&window.Notification===tabAlert)window.Notification=DesktopAlert
 }
 const suppressed=new Map()
 function quietSounds(){
 const sounds=store.getState()['features/base/sounds']
 if(!prefs.alerts)return
 for(const sound of sounds?.values?.()||[]){
 const el=sound.audioElement
 if(!el||suppressed.has(el)||typeof el.play!=='function')continue
 const original=el.play,quiet=()=>Promise.resolve()
 try{el.play=quiet;suppressed.set(el,()=>{if(el.play===quiet)el.play=original})}catch{}
 }
 }
 function restoreSounds(){for(const restore of suppressed.values())restore();suppressed.clear()}
 function setAlerts(mode){
 prefs.alerts=mode;save();hideMenus()
 routeAlerts(mode)
 bell.innerHTML=svg(bellShape+(mode?'<path d="M3 3l18 18"/>':''))
 bell.title=modesAlert[mode];bell.setAttribute('aria-label',bell.title)
 bell.setAttribute('aria-pressed',String(!!mode))
 if(mode===2)store.dispatch({type:'CLEAR_NOTIFICATIONS'})
 store.dispatch({type:'SET_NOTIFICATIONS_ENABLED',enabled:priorEnabled&&mode!==2})
 if(mode)quietSounds();else restoreSounds()
 }
 bell.onclick=bell.oncontextmenu=e=>{
 e.preventDefault();openUtility(bell)
 modesAlert.forEach((label,i)=>utility.append(button((i===(prefs.alerts||0)?'✓  ':'')+label,()=>setAlerts(i))))
 const settings=()=>store.getState()['features/base/settings']||{}
 const sounds={soundsReactions:'REACTION_SOUND',soundsIncomingMessage:'INCOMING_MSG_SOUND',soundsParticipantJoined:'PARTICIPANT_JOINED_SOUND',soundsParticipantLeft:'PARTICIPANT_LEFT_SOUND',soundsTalkWhileMuted:'TALK_WHILE_MUTED_SOUND',soundsParticipantKnocking:'KNOCKING_PARTICIPANT_SOUND'}
 const option=(key,label)=>{
 const chat=key==='notify.chatMessages',input=node('input'),row=node('label','meet-alert-choice')
 input.type='checkbox'
 input.checked=(chat?settings().userSelectedNotifications?.[key]:settings()[key])!==false
 const restricted=!chat&&((store.getState()['features/base/config']?.disabledSounds||cfg.disabledSounds||[]).includes(sounds[key])||key==='soundsReactions'&&store.getState()['features/base/conference']?.startReactionsMuted)
 input.disabled=restricted||(chat?prefs.alerts===2:!!prefs.alerts)
 if(restricted)input.checked=false
 input.onchange=()=>{
 const patch=chat?{userSelectedNotifications:{...settings().userSelectedNotifications,[key]:input.checked}}:{[key]:input.checked}
 store.dispatch({type:'SETTINGS_UPDATED',settings:patch})
 }
 row.append(input,node('span','',label));utility.append(row)
 }
 utility.append(node('div','',t('نمایش اعلان','Show notifications')))
 option('notify.chatMessages',t('پیام‌های گفت‌وگو','Chat messages'))
 utility.append(node('div','',t('پخش صدا','Play sounds')))
 option('soundsReactions',t('واکنش‌ها','Reactions'))
 option('soundsIncomingMessage',t('پیام دریافتی','Incoming message'))
 option('soundsParticipantJoined',t('ورود به اتاق','Participant joined'))
 option('soundsParticipantLeft',t('خروج از اتاق','Participant left'))
 option('soundsTalkWhileMuted',t('صحبت با میکروفون بسته','Speaking while muted'))
 option('soundsParticipantKnocking',t('ورود به اتاق انتظار','Lobby arrival'))
 utility.style.left=Math.max(4,head.clientWidth-utility.offsetWidth-8)+'px'
 }
 const full=tool(t('تمام‌صفحه','Full screen'),'',async()=>{
 try{
 if(document.fullscreenElement)await document.exitFullscreen()
 else await document.documentElement.requestFullscreen()
 }catch{notice(t('مرورگر اجازهٔ تمام‌صفحه نداد','Full screen unavailable'))}
 })
 function paintFull(){
 const on=!!document.fullscreenElement
 full.innerHTML=svg('<path d="'+(on?'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6':'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6')+'"/>')
 full.title=on?t('خروج از تمام‌صفحه','Exit full screen'):t('تمام‌صفحه','Full screen')
 full.setAttribute('aria-label',full.title)
 }
 document.addEventListener('fullscreenchange',paintFull);paintFull()
 const signal=tool(t('وضعیت اتصال','Connection status'),[0,1,2,3].map(i=>'<rect x="'+(2+i*5.5)+'" y="'+(17-4*i)+'" width="3" height="'+(4+i*4)+'" rx=".6"/>').join(''),()=>{openUtility(signal);paintSignal()})
 let stats={},lastSample=0,interrupted=false
 function paintSignal(){
 const live=Date.now()-lastSample<15000
 const down=interrupted||navigator.onLine===false
 const q=live?stats.connectionQuality:null
 const level=down?0:!Number.isFinite(q)?-1:q>=85?4:q>=65?3:q>=40?2:1
 signal.style.color=level<0?'var(--muted)':level>=3?'#259e79':level===2?'#d89426':'#e45555'
 signal.querySelectorAll('rect').forEach((r,i)=>r.style.fill=i<level?'currentColor':'none')
 signal.title=t('اتصال من','My connection')+' · '+(down?t('قطع','Disconnected'):level<0?t('نامشخص','Unknown'):Math.round(q)+'%')
 signal.setAttribute('aria-label',signal.title)
 if(utilityButton!==signal||utility.hidden)return
 utility.replaceChildren(node('strong','meet-menu-label',signal.title))
 const metric=(label,value,unit)=>utility.append(node('div','',label+'  '+(!down&&live&&Number.isFinite(value)?Math.round(value)+' '+unit:'—')))
 metric(t('تأخیر رفت و برگشت','Round trip'),stats.jvbRTT??stats.transport?.[0]?.rtt,'ms')
 metric(t('افت بسته‌ها','Packet loss'),stats.packetLoss?.total,'%')
 metric(t('دریافت','Download'),stats.bitrate?.download,'kbps')
 metric(t('ارسال','Upload'),stats.bitrate?.upload,'kbps')
 }
 const events=window.JitsiMeetJS?.events
 const listeners=[
 [events?.connectionQuality?.LOCAL_STATS_UPDATED||'cq.local_stats_updated',s=>{stats=s||{};lastSample=Date.now();paintSignal()}],
 [events?.conference?.CONNECTION_INTERRUPTED||'conference.connectionInterrupted',()=>{interrupted=true;paintSignal()}],
 [events?.conference?.CONNECTION_RESTORED||'conference.connectionRestored',()=>{interrupted=false;paintSignal()}]]
 for(const [event,fn] of listeners)conf.on?.(event,fn)
 for(const b of [signal,bell,full])b.className='meet-device meet-extra'
 signal.style.marginLeft='auto'
 if(prefs.alerts)setAlerts(prefs.alerts)
 const dismissUtility=e=>{if(!utility.contains(e.target)&&!utilityButton?.contains(e.target))utility.hidden=true}
 document.addEventListener('pointerdown',dismissUtility)
 head.replaceChildren(logo,title,classButton,picker,more,speaker,soundArrow,mic,micArrow,cam,camArrow,hand,react,signal,bell,full,end,menu,reactionList,soundMenu,deviceMenu,classMenu,utility)
 rebuildMenus()
 for(const panel of [menu,reactionList,soundMenu,deviceMenu,classMenu])panel.dir=root.dir
 title.dir='auto'

 const announce=button(t('توقف اعلام همگانی','Stop broadcast'),stopAnnouncement)
 announce.className='meet-announce';announce.hidden=true
 const ear=button('',()=>receiver?.resume())
 ear.className='meet-announce';ear.hidden=true
 head.insertBefore(announce,signal);head.insertBefore(ear,signal)
 let sender,voiceNext=0,session='',voiceSeq=0,listening=false
 function liveMic(){
 return (store.getState()['features/base/tracks']||[]).find(tr=>tr.local&&tr.mediaType==='audio'&&!tr.muted&&!tr.jitsiTrack?.isMuted?.())?.jitsiTrack?.getOriginalStream?.()?.getAudioTracks().find(x=>x.enabled&&x.readyState==='live')
 }
 function stopAnnouncement(){
 if(!sender)return
 const last=sender;sender=null
 last.processor.onaudioprocess=null;last.processor.disconnect();last.ctx.close()
 announce.hidden=true
 last.queue.finally(()=>rpc('announce',{stop:true}).catch(()=>{}))
 }
 async function broadcast(){
 hideMenus()
 if(sender)return stopAnnouncement()
 if(!host||!hadRooms)return
 const track=liveMic()
 if(!track){notice(t('ابتدا میکروفون را روشن کنید','Unmute your microphone first'));return}
 if(!confirm(t('صدای میکروفون برای همهٔ اتاق‌ها از طریق سرور جلسه پخش می‌شود. این اعلام رمزگذاری سرتاسری ندارد. شروع شود؟','Broadcast your microphone to all rooms through the room server? This announcement is not end-to-end encrypted.')))return
 let ctx
 try{
 ctx=new AudioContext({sampleRate:16000})
 const input=ctx.createMediaStreamSource(new MediaStream([track]))
 const processor=ctx.createScriptProcessor(4096,1,1)
 const run=sender={ctx,processor,track,queue:Promise.resolve(),pending:0}
 announce.hidden=false
 processor.onaudioprocess=e=>{
 if(sender!==run)return
 if(!host||!hadRooms||liveMic()!==track)return stopAnnouncement()
 if(run.pending>=4)return
 const samples=e.inputBuffer.getChannelData(0)
 const bytes=Int16Array.from(samples,x=>Math.round(32767*Math.max(-1,Math.min(1,x))))
 const pcm=btoa(String.fromCharCode(...new Uint8Array(bytes.buffer)))
 run.pending++
 run.queue=run.queue.then(()=>sender===run?rpc('announce',{pcm}):null).catch(()=>{
 if(sender===run){stopAnnouncement();notice(t('پخش همگانی قطع شد','Broadcast interrupted'))}
 }).finally(()=>run.pending--)
 }
 input.connect(processor);processor.connect(ctx.destination);await ctx.resume()
 }catch{if(sender)stopAnnouncement();else ctx?.close();notice(t('پخش صدا ممکن نیست','Could not broadcast audio'))}
 }
 function syncVoiceVolume(){
 if(!receiver)return
 playGain.gain.value=silent?0:Number(gain.value)/100
 if(receiver.setSinkId&&receiver.sinkId!==sink)receiver.setSinkId(sink).catch(()=>{})
 }
 async function listenVoice(){
 if(listening||disposed||!ticket.access||!hadRooms&&!scope)return
 listening=true
 try{
 const packet=await rpc('listen',{session,seq:voiceSeq})
 if(disposed)return
 if(!packet){ear.hidden=true;return}
 if(packet.session!==session){session=packet.session;voiceSeq=0;voiceNext=0}
 if(!packet.chunks.length)return
 if(!receiver){
 receiver=new AudioContext()
 playGain=receiver.createGain();playGain.connect(receiver.destination);syncVoiceVolume()
 }
 ear.hidden=false
 ear.textContent=receiver.state==='suspended'?t('پخش صدای میزبان','Play announcement'):t('اعلام همگانی · ','Broadcast · ')+packet.name
 for(const c of packet.chunks){
 if(c.seq<=voiceSeq)continue
 voiceSeq=c.seq
 const bytes=new Int16Array(Uint8Array.from(atob(c.pcm),x=>x.charCodeAt(0)).buffer)
 const audio=receiver.createBuffer(1,bytes.length,16000)
 audio.getChannelData(0).set(Float32Array.from(bytes,x=>x/32768))
 const source=receiver.createBufferSource();source.buffer=audio;source.connect(playGain)
 voiceNext=Math.max(receiver.currentTime+.035,voiceNext)
 if(voiceNext>receiver.currentTime+1.6)continue
 source.start(voiceNext);voiceNext+=audio.duration
 }
 }catch{ear.hidden=true}
 finally{listening=false}
 }
 const voiceClock=setInterval(()=>{
 if(sender&&(!host||!hadRooms||liveMic()!==sender.track))stopAnnouncement()
 if(!scope&&!hadRooms){ear.hidden=true;return}
 listenVoice()
 },300)
 const levelEvent=window.JitsiMeetJS?.events?.conference?.TRACK_AUDIO_LEVEL_CHANGED||'conference.audioLevelsChanged'
 const microphones=new Map(),voiceTimers=new Map()
 function statusIcon(kind,label,path){
 const icon=node('span','meet-status-'+kind)
 icon.title=label;icon.setAttribute('role','img');icon.setAttribute('aria-label',label)
 icon.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>'
 return icon
 }
 function setVoice(icon,on){
 const label=on?t('در حال صحبت','Speaking'):t('میکروفون روشن','Microphone on')
 icon.classList.toggle('talking',on);icon.title=label;icon.setAttribute('aria-label',label)
 }
 function onLevel(id,level){
 if(!(level>0.025)||!microphones.has(id))return
 if(!voiceTimers.has(id))setVoice(microphones.get(id),true)
 clearTimeout(voiceTimers.get(id))
 voiceTimers.set(id,setTimeout(()=>{
 voiceTimers.delete(id)
 if(microphones.has(id))setVoice(microphones.get(id),false)
 },450))
 }
 conf.on?.(levelEvent,onLevel)
 let prevRoster='',tiles=new Map()
 const hostCameras=panels[9].children[1]
 let cameraPlan={main:[],hosts:[],rev:0},dragCamera=''
 function syncCameras(next){
 if(next&&next.rev>cameraPlan.rev)cameraPlan=next
 }
 function sizeGrid(grid){
 const n=grid.childElementCount,w=grid.clientWidth-16,h=grid.clientHeight-16
 if(!n||w<=0||h<=0)return
 let best=0,columns=1
 for(let i=1;i<=n;i++){
 const rows=Math.ceil(n/i)
 const score=Math.min((w-8*(i-1))/i,(h-8*(rows-1))/rows*16/9)
 if(score>best){columns=i;best=score}
 }
 grid.style.gridTemplateColumns='repeat('+columns+', minmax(0,1fr))'
 grid.style.gridTemplateRows='repeat('+Math.ceil(n/columns)+', minmax(0,1fr))'
 }
 const cameraObserver=new ResizeObserver(entries=>entries.forEach(({target})=>sizeGrid(target)))
 for(const grid of [cameras,hostCameras]){
 grid.classList.add('meet-camera-grid');cameraObserver.observe(grid)
 grid.ondragover=e=>{if(host&&dragCamera){e.preventDefault();e.dataTransfer.dropEffect='move'}}
 grid.ondrop=async e=>{
 if(!host||!dragCamera)return
 e.preventDefault()
 const target=e.target.closest('.meet-tile')?.dataset.endpoint
 if(target===dragCamera)return
 const ids=container=>Array.from(container.children,x=>x.dataset.endpoint).filter(x=>x!==dragCamera)
 const main=ids(cameras),hosts=ids(hostCameras),order=grid===cameras?main:hosts
 order.splice(target?order.indexOf(target):order.length,0,dragCamera)
 try{syncCameras(await rpc('camera-order',{main,hosts}));refresh(store.getState())}
 catch{notice(t('جابجایی دوربین ذخیره نشد','Camera order was not saved'))}
 }
 }
 function arrangeCameras(){
 for(const [grid,key,index] of [[cameras,'main',2],[hostCameras,'hosts',9]]){
 const list=[...tiles.values()].filter(x=>x.group===key)
 const order=cameraPlan[key]
 const position=id=>order.includes(id)?order.indexOf(id):Number.MAX_SAFE_INTEGER
 list.sort((a,b)=>position(a.id)-position(b.id)||a.id.localeCompare(b.id))
 for(const [i,entry] of list.entries()){
 if(grid.children[i]!==entry.tile){
 grid.insertBefore(entry.tile,grid.children[i]||null)
 entry.v.play().catch(()=>{})
 }
 }
 sizeGrid(grid)
 if(!list.length){clearTemporary(index);continue}
 if(!list.some(x=>x.justStarted)||boxes[index])continue
 const rect=index===9?[2,3,24,30]:[2,61,52,37]
 if(editable()){
 boxes[index]=slots()[index]||rect
 panels[index].onpointerdown();place(index);save();publishLayout()
 }else{temporaryPanels.set(index,rect);place(index)}
 }
 }
 function refresh(state){
 quietSounds()
 paintSignal()
 overflowTrigger()
 end.hidden=!mayEnd()
 const participants=state['features/base/participants']||{}
 const all=[participants.local,...(participants.remote?.values?.()||[])].filter(p=>p&&!p.fakeParticipant)
 const tracks=state['features/base/tracks']||[]
 const hasRooms=roomList().some(r=>!r.isMainRoom)
 if(hasRooms!==hadRooms){hadRooms=hasRooms;setGroupMode(hasRooms)}
 syncGroups()
 paintToolbar(state,tracks);enforce(state,all,tracks);refreshContent(state,tracks)
 roster=all;paintReactions()
 for(const p of all)known.set(p.id,who(p))
 const mod=state['features/av-moderation']||{}
 const unmuted=new Set(tracks.filter(x=>x.mediaType==='audio'&&!x.muted&&!x.jitsiTrack?.isMuted?.()).map(x=>x.local?participants.local?.id:x.participantId))
 const micState=p=>ticket.access&&!permission(p,'audio')?'':unmuted.has(p.id)?'on':
 (ticket.access||!mod.audioModerationEnabled||p.role==='moderator'||(p.local?mod.audioUnmuteApproved:mod.audioWhitelist?.[p.id]))?'muted':''
 const hash=JSON.stringify(all.map(p=>[p.id,who(p),role(p),!!profile(p),isHost(),p.raisedHandTimestamp,reactionOf(p),profile(p)?.screenRequested,micState(p),canSend(state,p),conf.getParticipantById?.(p.id)?.getProperty?.('meetChatColor')]))
 if(hash!==prevRoster&&!roleDrag){
 prevRoster=hash;people.replaceChildren();microphones.clear();userRows.clear()
 ;[t('صف نوبت','Raised hands'),t('میزبان','Hosts'),t('ارائه‌دهنده','Presenters'),t('شرکت‌کننده','Participants')].forEach((label,index)=>{
 const list=all.filter(p=>index===0?!!p.raisedHandTimestamp:!p.raisedHandTimestamp&&role(p)===index-1).sort((a,b)=>Number(a.raisedHandTimestamp||0)-Number(b.raisedHandTimestamp||0)||who(a).localeCompare(who(b),'fa')||String(a.id).localeCompare(String(b.id)))
 if(!list.length&&(!isHost()||!index))return
 const drop=node('small','meet-role-label',label+' · '+number(list.length))
 roleTarget(drop,index);people.append(drop)
 for(const p of list){
 const row=node('div','meet-user')
 row.append(avatar(node('i'),p),node('bdi','',who(p)))
 roleTarget(row,index)
 if(isHost()&&!p.local&&profile(p)&&!profile(p).originalHost){
 row.draggable=true
 row.ondragstart=e=>{if(groupMode)return;roleDrag=p;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',who(p))}
 row.ondragend=()=>{roleDrag=null;people.querySelectorAll('.meet-role-target').forEach(x=>x.classList.remove('meet-role-target'))}
 }
 if(!p.local&&(canSend(state,p)||isHost()&&role(p)!==0)){
 row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-haspopup','true')
 row.oncontextmenu=e=>accessMenu(e,p,row)
 row.onclick=e=>accessMenu(e,p,row)
 row.onkeydown=e=>{if(['Enter',' ','ContextMenu'].includes(e.key))accessMenu(e,p,row)}
 }
 const status=node('span','meet-user-status'),mic=micState(p)
 if(mic){
 const muted=mic==='muted'
 const icon=statusIcon('mic',muted?t('میکروفون بسته','Muted'):t('میکروفون روشن','Microphone on'),
 '<path d="M12 16v5m-3 0h6"/>'+(muted?
 '<path d="M3 3l18 18M9 4a3 3 0 0 1 6 1v5M9 9v1a3 3 0 0 0 3 3M5 10a7 7 0 0 0 11 6M19 10q0 2-1 3"/>':
 '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M6 10a6 6 0 0 0 12 0"/><path class="voice-waves" d="M3 6v6m18-6v6"/>'))
 if(!muted){microphones.set(p.id,icon);setVoice(icon,voiceTimers.has(p.id))}
 else icon.classList.add('muted')
 status.append(icon)
 }
 const reaction=reactions.find(([key])=>key===reactionOf(p))
 if(reaction)status.append(statusIcon('reaction',reaction[1],reaction[2]))
 if(p.raisedHandTimestamp)status.append(statusIcon('hand',t('دست بالا','Hand raised'),'<path d="M7 13V5a1.5 1.5 0 0 1 3 0v6V3a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v9a7 7 0 0 1-12 5l-5-7q0-3 3-2z"/>'))
 if(isHost()&&profile(p)?.screenRequested)status.append(statusIcon('hand',t('درخواست اشتراک صفحه','Screen sharing requested'),'<rect x="2" y="3" width="20" height="15" rx="2"/><path d="M8 21h8M12 14V7m-4 4 4-4 4 4"/>'))
 if(status.childElementCount)row.append(status)
 userRows.set(p.id,row);people.append(row)
 }
 })
 }
 updateGroups()
 const c=state['features/chat']
 if(c?.isOpen&&c.focusedTab==='polls-tab'&&!blocked(8)){
 requestedPoll=true
 if(panels[8].hidden)openPanel(8)
 if(written)pollMode(false)
 dock()
 }else{
 if(requestedPoll){
 requestedPoll=false
 if(!written){temporaryPanels.delete(8);boxes[8]=null;place(8);save()}
 }
 if(c?.isOpen&&!c.isLobbyChatActive&&!blocked(3)){
 if(c.privateMessageRecipient||!c.focusedTab||c.focusedTab==='chat-tab'){
 store.dispatch({type:'CLOSE_CHAT'})
 showChat(c.privateMessageRecipient?.id||'')
 }else{
 if(panels[3].hidden)showChat(thread)
 dock()
 }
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
 tile.append(v,caption)
 tile.ondragstart=e=>{
 if(!host){e.preventDefault();return}
 dragCamera=tile.dataset.endpoint
 e.dataTransfer.setData('text/plain',dragCamera);e.dataTransfer.effectAllowed='move'
 }
 tile.ondragend=()=>{dragCamera=''}
 entry={v,caption,tile};tiles.set(p.id,entry)
 }
 const {v,caption,tile}=entry
 const endpoint=p.local?conf.myUserId?.()||p.id:p.id
 const group=cameraPlan.hosts.includes(endpoint)?'hosts':cameraPlan.main.includes(endpoint)?'main':role(p)===0?'hosts':'main'
 entry.justStarted=entry.group!==group
 entry.id=tile.dataset.endpoint=endpoint
 entry.group=group
 if(tile.draggable!==host)tile.draggable=host
 if(v.srcObject!==source){v.srcObject=source;v.play().catch(()=>{})}
 if(caption.textContent!==who(p))caption.textContent=who(p)
 tile.classList.toggle('speaking',!!p.dominantSpeaker)
 }
 for(const [key,item] of tiles)if(!current.has(key)){item.v.srcObject=null;item.tile.remove();tiles.delete(key)}
 arrangeCameras()
 }
 return {refresh,destroy(){
 document.removeEventListener('pointerdown',dismissUtility)
 clearTimeout(noteTimer);cameraObserver.disconnect();clearInterval(boardClock);panLayer.remove()
 routeAlerts(0)
 document.removeEventListener('fullscreenchange',paintFull)
 for(const [event,fn] of listeners)conf.off?.(event,fn)
 restoreSounds()
 if(prefs.alerts===2)store.dispatch({type:'SET_NOTIFICATIONS_ENABLED',enabled:priorEnabled})
 if(mergedButtons&&store.getState()['features/toolbox']?.toolbarButtons===mergedButtons)store.dispatch({type:'SET_TOOLBAR_BUTTONS',toolbarButtons:originalButtons})
 clearInterval(voiceClock);stopAnnouncement();receiver?.close();receiver=null
 soundObserver.disconnect();silent=false;gain.value=100;peerGain.clear();syncSound()
 clearInterval(viewTimer);if(modal.open)modal.close()
 conf.off?.(leftEvent,readEnding)
 readEnding()
 conf.off?.(colorEvent,receiveColor)
 conf.off?.(levelEvent,onLevel)
 for(const timer of voiceTimers.values())clearTimeout(timer)
 clearTimeout(layoutTimer);document.removeEventListener('keydown',escapeZoom,true);page.classList.remove('meet-max');clearInterval(rightsTimer);clearTimeout(hideNotice);clearInterval(pollTimer);closeContent();portals.disconnect();menuResize.disconnect()
 for(const event of triggers)document.removeEventListener(event,remember,true)
 cancelAnimationFrame(pageFrame);scrollObserver.disconnect();observer.disconnect();document.removeEventListener('pointerdown',outside)
 for(const {v} of tiles.values())v.srcObject=null
 root.remove();page.classList.remove('meet-live','meet-light')
 }}
}
let mounted,previous,unsubscribe,frame,changingRoom=false
function sync(){
 const store=window.APP?.store
 if(!store?.getState)return
 if(!unsubscribe)unsubscribe=store.subscribe(()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;sync()})})
 const state=store.getState(),conf=state['features/base/conference']?.conference
 if(!initializedLanguage&&state['features/base/config']&&document.documentElement.lang){
 initializedLanguage=true
 nativeLanguage(store,en?'en':'fa')
 }
 const page=document.getElementById('videoconference_page')
 const pre=document.querySelector('.premeeting-screen:has([data-testid="prejoin.screen"])')
 if((pre||conf)&&ticket.path&&location.pathname==='/'+id&&/^\/class\/(?:[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(ticket.path)){
 if(!document.querySelector('base')){
 const base=document.createElement('base');base.href=location.origin+'/';document.head.prepend(base)
 }
 history.replaceState(history.state,'',ticket.path)
 }
 seedDisplayName(store,state,pre)
 if(pre){
 pre.dir=en?'ltr':'rtl'
 window.meetBrand?.(localStorage.theme==='light')
 pre.dataset.light=String(localStorage.theme==='light')
 const input=pre.querySelector('#premeeting-name-input')
 if(input)input.dir='auto'
 const join=pre.querySelector('[data-testid="prejoin.joinMeeting"]')
 if(join)join.setAttribute('aria-label',t('ورود به اتاق','Join room'))
 const title=pre.querySelector('h1')
 if(title){title.dataset.meetTitle=ticket.name||t('دیدار ابری','Didar Abri');title.setAttribute('aria-label',ticket.name||t('دیدار ابری','Didar Abri'))}
 }
 if(previous&&previous!==conf){
 mounted?.destroy();mounted=null
 if(!conf&&!changingRoom&&state['features/base/conference']?.leaving){sessionStorage.removeItem('meet.class.'+id)}
 previous=null
 }
 if(!page||!conf||!page.querySelector('#videospace'))return
 if(!page.querySelector('.meet-room')){
 mounted?.destroy()
 changingRoom=false;mounted=workspace(page,store,conf)
 previous=conf
 }
 page.classList.add('meet-live')
 mounted?.refresh(state)
}
document.addEventListener('DOMContentLoaded',sync)
window.addEventListener('load',sync)
window.setInterval(sync,1200)
})()
