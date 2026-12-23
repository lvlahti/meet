import {writeFileSync,chmodSync,copyFileSync,readFileSync,mkdirSync,existsSync,appendFileSync,rmSync,createReadStream,renameSync,lstatSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes} from 'node:crypto'

const root=process.env.MEET_EXCHANGE||join(tmpdir(),'meet-content-'+process.pid)
const grants=new Map(),active=new Map(),pending=new Map()
// Grants are process-local. Discard orphaned presentation folders on a portal restart.
if(root==='/exchange'&&existsSync(root)){
 for(const name of readdirSync(root)){
  if(/^[0-9a-f]{48}$/.test(name))rmSync(join(root,name),{recursive:true,force:true})
 }
}
const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',
 mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime'}
const docs='pdf doc docx ppt pptx pps ppsx xls xlsx odt odp ods rtf txt csv'.split(' ')
const key=()=>randomBytes(24).toString('hex')
const fail=status=>{throw Object.assign(Error(),{status})}
const polls=new Map()
const capabilities=['audio','video','desktop','documents','board','notes']
const layouts=new Map()
const flags=process.env.MEET_CHAT_FLAGS
function setChatGate(room,locked){
 if(!flags||!/^[a-f0-9]{48}$/.test(room))return
 const flag=join(flags,room+'.locked')
 if(!locked){rmSync(flag,{force:true});return}
 writeFileSync(flag,'1')
 chmodSync(flag,0o644)
}
// Session locks expire when the portal restarts.
if(flags)for(const entry of readdirSync(flags)){
 if(/^[a-f0-9]{48}\.locked$/.test(entry))setChatGate(entry.slice(0,48),false)
}
const resources=new Map(),library=new Map()
let db,vault
export function initStorage(database,path){
 db=database;vault=path+'.files'
 db.exec(`CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,room TEXT,owner TEXT,bytes INTEGER,data TEXT);
 CREATE INDEX IF NOT EXISTS assets_owner ON assets(owner);
 CREATE INDEX IF NOT EXISTS assets_room ON assets(room);
 CREATE TABLE IF NOT EXISTS room_layouts(room TEXT,mode INTEGER,title TEXT,data TEXT,PRIMARY KEY(room,mode));
 CREATE TABLE IF NOT EXISTS room_chat(seq INTEGER PRIMARY KEY AUTOINCREMENT,room TEXT,member TEXT,msgid TEXT,name TEXT,body TEXT,color TEXT,at INTEGER,UNIQUE(room,member,msgid));
 CREATE INDEX IF NOT EXISTS chat_page ON room_chat(room,seq);
 CREATE TABLE IF NOT EXISTS room_notes(room TEXT PRIMARY KEY,data TEXT);
 CREATE TABLE IF NOT EXISTS workspace(room TEXT PRIMARY KEY,layout TEXT,asset TEXT)`)
 if(existsSync(vault))for(const k of readdirSync(vault)){
  if(/^[a-f0-9]{48}$/.test(k)&&!db.prepare('SELECT 1 FROM assets WHERE id=?').get(k))discard(k)
 }
}
function discard(k){rmSync(join(vault,k),{force:true,recursive:true})}
export function usage(owner){
 return db.prepare('SELECT coalesce(sum(bytes),0) AS n FROM assets WHERE owner=?').get(owner).n
}
function checkSpace(owner,bytes,skip){
 if(!owner)return
 const quota=db.prepare('SELECT quota FROM customers WHERE username=?').get(owner)?.quota
 let reserved=0
 for(const p of pending.values())if(p.account===owner&&p!==skip)reserved+=p.size
 if(!quota||usage(owner)+reserved+bytes>quota*1024**3)fail(507)
}
function assets(room){
 return db.prepare('SELECT data FROM assets WHERE room=? ORDER BY rowid DESC').all(room).map(x=>JSON.parse(x.data))
}
function saveAsset(p){
 const {key,room,size,type,ext,name,docs,pages}=p
 const folder=join(vault,key)
 mkdirSync(folder,{recursive:true,mode:0o700})
 let bytes=size
 if(docs){
 for(let i=1;i<=pages;i++){
 const page='page-'+i+'.jpg',src=join(p.dir,page),info=lstatSync(src)
 if(!info.isFile())fail(422)
 bytes+=info.size
 }
 }
 checkSpace(p.account,bytes,p)
 if(p.dir!==folder){
 if(!docs)copyFileSync(join(p.dir,'file'),join(folder,'file'))
 else for(let i=1;i<=pages;i++){
 const page='page-'+i+'.jpg'
 copyFileSync(join(p.dir,page),join(folder,page))
 }
 }
 const item={key,room,size,type,ext,name,docs,pages,bytes,created:Date.now()}
 db.prepare('INSERT INTO assets VALUES(?,?,?,?,?)').run(key,room,p.account,bytes,JSON.stringify(item))
 pending.delete(room)
 if(p.dir!==folder)rmSync(p.dir,{force:true,recursive:true})
 return item
}
function selectAsset(id,item,token){
 db.prepare('INSERT INTO workspace(room,asset) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET asset=excluded.asset').run(id,item?.key||null)
 clear(active,id)
 if(item)active.set(id,{...item,dir:join(vault,item.key),stored:true,owner:token,page:1,time:0,playing:false,until:Date.now()+90000})
}
export function purgeRoom(id){
 const list=assets(id)
 db.prepare('DELETE FROM room_layouts WHERE room=?').run(id)
 db.prepare('DELETE FROM room_chat WHERE room=?').run(id)
 db.prepare('DELETE FROM room_notes WHERE room=?').run(id)
 db.prepare('DELETE FROM workspace WHERE room=?').run(id)
 db.prepare('DELETE FROM assets WHERE room=?').run(id)
 setChatGate(id,false);resources.delete(id);layouts.delete(id);clear(active,id);clear(pending,id)
 for(const item of list)discard(item.key)
}
export function entryLocked(room){
 const x=resources.get(room.id)
 return x?.version===room.version&&x.until>Date.now()&&x.locked
}
function safeLink(value){
 let u
 try{u=new URL(value)}catch{fail(400)}
 if(u.protocol!=='https:'||u.username||u.password||u.href.length>2048)fail(400)
 return u.href
}
function textField(value,limit=1000){
 if(typeof value!=='string'||!value.trim()||value.length>limit)fail(400)
 return value.trim()
}
const reactionPolicies=new Map()
const reactions=new Set(['like','dislike','heart','laugh','thanks','angry','think','surprise','fire','party'])
export function grant(room,role,config={},member=key(),name=''){
 const defaults=Object.fromEntries(capabilities.map(k=>[k,config['rights.'+k]===true]))
 const rights=Object.fromEntries(capabilities.map(k=>[k,role!=='participant'||defaults[k]]))
 const token=key()
 const chatMax=db.prepare("SELECT max(seq) AS last FROM room_chat WHERE room=?").get(room.id).last||0
 grants.set(token,{member,name,chatMax,chatEnabled:!config.disableChat,defaults,rights,originalHost:role==='host',room:room.id,version:room.version,polls:!config.disablePolls,write:['host','presenter'].includes(role),host:role==='host',until:Date.now()+3600000})
 return token
}
function survey(cmd,g,token,args){
 if(!g.polls)fail(403)
 const id=g.room
 let p=polls.get(id)
 if(p&&(p.version!==g.version||p.until<Date.now())){polls.delete(id);p=null}
 if(cmd==='poll-start'){
  if(!g.write)fail(403)
  if(p&&!p.closed)fail(409)
  const {kind,question}=args
  if(!['single','multi','text'].includes(kind)||typeof question!=='string'||!question.trim()||question.length>400)fail(400)
  const options=kind==='text'?[]:args.options
  if(!Array.isArray(options)||options.length>12||kind!=='text'&&options.length<2||
   options.some(x=>typeof x!=='string'||!x.trim()||x.length>160)||new Set(options.map(x=>x.trim())).size!==options.length)fail(400)
  p={key:key(),version:g.version,question:question.trim(),kind,options,answers:new Map(),closed:false,until:g.until}
  polls.set(id,p)
 }else if(cmd!=='poll-read'){
  if(!p||p.key!==args.key||p.closed)fail(409)
  if(cmd==='poll-close'){
   if(!g.write)fail(403)
   p.closed=true
  }else if(cmd==='poll-vote'){
   const a=args.answer
   if(p.kind==='text'){
    if(typeof a!=='string'||!a.trim()||a.length>1000)fail(400)
   }else if(!Array.isArray(a)||!a.length||a.length>p.options.length||p.kind==='single'&&a.length!==1||
    new Set(a).size!==a.length||a.some(i=>!Number.isInteger(i)||i<0||i>=p.options.length))fail(400)
   p.answers.set(token,a)
  }else fail(400)
 }
 if(!p)return null
 const {key:pollId,kind,question,options,closed,answers}=p
 const result={key:pollId,kind,question,options,closed,count:answers.size,answer:answers.get(token)}
 if(kind==='text'){
  if(g.write)result.responses=[...answers.values()]
 }else if(g.write||closed){
  result.totals=options.map(()=>0)
  for(const vote of answers.values())for(const i of vote)result.totals[i]++
 }
 return result
}
function clear(map,id){
 const file=map.get(id)
 if(file){map.delete(id);if(file.stored)return;if(file.processing&&file.account!==undefined)discard(file.key);rmSync(file.dir,{recursive:true,force:true})}
}
setInterval(()=>{
 for(const [id,v] of resources){
  if(v.voice&&Date.now()-v.voice.at>1800)delete v.voice
  if(v.until<Date.now()){if(v.chat?.locked)setChatGate(id,false);resources.delete(id)}
 }
 for(const [k,f] of library)if(f.until<Date.now())clear(library,k)
 for(const [id,l] of layouts)if(l.until<Date.now())layouts.delete(id)
 for(const [id,p] of reactionPolicies)if(p.until<Date.now())reactionPolicies.delete(id)
 for(const [id,p] of polls)if(p.until<Date.now())polls.delete(id)
 for(const [k,v] of grants)if(v.until<Date.now())grants.delete(k)
 for(const m of [active,pending])for(const [id,f] of m)if(f.until<Date.now())clear(m,id)
},15000).unref()
export async function content(req,res,read,send,management){
 const token=management?.token||req.headers['x-meet-access'],g=management||grants.get(token)
 if(!g||g.until<Date.now())fail(403)
 const r=read(g.room)
 if(!r||!management&&r.active===false||r.version!==g.version)fail(403)
 const cmd=req.headers['x-meet-action']
 if(management&&(!['assets','asset-remove','asset-get','start','chunk','finish'].includes(cmd)||req.headers['x-meet-group']))fail(403)
 const parts=[];let size=0
 for await(const chunk of req){size+=chunk.length;if(size>768*1024)fail(413);parts.push(chunk)}
 if(read(g.room)?.version!==g.version||management&&!management.valid())fail(403)
 const data=Buffer.concat(parts)
 const args=cmd==='chunk'?{}:JSON.parse(data.toString())
 const base=g.room,scope=req.headers['x-meet-group']||''
 let lobby=resources.get(base)
 if(!lobby||lobby.version!==g.version||lobby.until<Date.now()){
 if(lobby?.chat?.locked)setChatGate(base,false)
 lobby={version:g.version,until:g.until,links:[],questions:[],team:[],title:r.name,locked:false}
 resources.set(base,lobby)
 }
 lobby.until=Math.max(lobby.until,g.until)
 const rooms=lobby.rooms??=new Map()
 if(cmd==='group-list'){
 if(!g.host)fail(403)
 if(!Array.isArray(args.rooms)||args.rooms.length>100||!args.rooms.every(a=>typeof a.id==='string'&&/^[\w.-]{1,160}$/.test(a.id)&&Array.isArray(a.members)&&a.members.every(m=>typeof m==='string')))fail(400)
 for(const [name,group] of rooms)if(!args.rooms.some(a=>a.id===name)){
 const uid=group.uid
 for(const map of [active,pending])clear(map,uid)
 for(const [k,f] of library)if(f.room===uid)clear(library,k)
 for(const map of [resources,layouts,polls,reactionPolicies])map.delete(uid)
 rooms.delete(name)
 }
 for(const a of args.rooms)rooms.set(a.id,{uid:rooms.get(a.id)?.uid||base+':'+key(),members:new Set(a.members)})
 return send({})
 }
 if(cmd==='announce'){
 if(!g.host)fail(403)
 if(args.stop){if(lobby.voice?.owner===token)delete lobby.voice;return send({})}
 if(!rooms.size||typeof args.pcm!=='string'||args.pcm.length!==10924||!/^[A-Za-z0-9+/]{10923}=$/.test(args.pcm)||Buffer.from(args.pcm,'base64').length!==8192)fail(400)
 let stream=lobby.voice
 if(stream&&Date.now()-stream.at<1800&&stream.owner!==token)fail(409)
 if(!stream||stream.owner!==token||Date.now()-stream.at>1800)stream=lobby.voice={owner:token,session:key(),chunks:[],seq:0}
 stream.at=Date.now()
 stream.chunks.push({seq:++stream.seq,pcm:args.pcm})
 if(stream.chunks.length>5)stream.chunks.shift()
 return send({})
 }
 if(cmd==='listen'){
 const v=lobby.voice
 if(!v||Date.now()-v.at>1800||v.owner===token)return send(null)
 const sender=grants.get(v.owner)
 if(!sender?.host||sender.until<Date.now())return send(null)
 const groupOf=m=>[...rooms.values()].find(x=>x.members.has(m))
 if(groupOf(sender.member)===groupOf(g.member))return send(null)
 return send({session:v.session,name:sender.name,chunks:v.chunks.filter(c=>v.session!==args.session||c.seq>args.seq)})
 }
 if(cmd==='role'){
 if(!g.host||!['host','presenter','participant'].includes(args.role))fail(403)
 const target=[...grants.values()].find(x=>x.room===base&&x.member===args.member&&x.version===g.version&&x.until>Date.now())
 if(!target||target===g||target.originalHost)fail(403)
 target.host=args.role==='host';target.write=args.role!=='participant'
 for(const k of capabilities)target.rights[k]=target.write||target.defaults[k]
 target.screenUntil=0;target.boardRequest=0
 if(!target.rights.documents)for(const map of [pending,active])if(grants.get(map.get(base)?.owner)===target)clear(map,base)
 return send({})
 }
 const group=rooms.get(scope)
 if(scope&&!group?.members.has(g.member))fail(403)
 if(!scope&&[...rooms.values()].some(x=>x.members.has(g.member))&&!['ending-read','ending'].includes(cmd))fail(403)
 const id=scope?group.uid:base
 if(!scope&&!layouts.has(id)){
 const saved=db.prepare('SELECT layout FROM workspace WHERE room=?').get(id)?.layout
 if(saved)layouts.set(id,JSON.parse(saved))
 }
 const canShare=g.write||!!scope
 let space=resources.get(id)
 if(!space||space.version!==g.version||space.until<Date.now()){
  space={version:g.version,until:g.until,links:[],questions:[],team:[],title:r.name,locked:false}
  resources.set(id,space)
 }
 space.until=Math.max(space.until,g.until)
 if(!scope&&space.memo===undefined)space.memo=JSON.parse(db.prepare('SELECT data FROM room_notes WHERE room=?').get(id)?.data||'null')
 if(['chat-post','chat-history','chat-export'].includes(cmd)){
  if(scope||!g.chatEnabled)fail(403)
  if(cmd==='chat-post'){
   if(space.chat?.locked||args.cleared!==(space.chat?.cleared||0))fail(403)
   if(args.privateMessage||args.recipientId||typeof args.body!=='string'||!args.body.trim()||args.body.length>10000||
    typeof args.msgid!=='string'||!/^[\w-]{1,100}$/.test(args.msgid)||!/^#[a-f0-9]{6}$/i.test(args.color))fail(400)
   db.prepare('INSERT INTO room_chat(room,member,msgid,name,body,color,at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(room,member,msgid) DO NOTHING')
    .run(id,g.member,args.msgid,g.name,args.body,args.color,Date.now())
   return send({})
  }
  if(cmd==='chat-history'){
   const max=Number.isSafeInteger(args.before)?Math.min(g.chatMax,args.before-1):g.chatMax
   const rows=db.prepare('SELECT seq,name,body,color,at FROM room_chat WHERE room=? AND seq<=? ORDER BY seq DESC LIMIT 101').all(id,max)
   return send({more:rows.length>100,rows:rows.slice(0,100).reverse()})
  }
  if(!g.host)fail(403)
  res.setHeader('Content-Type','text/plain; charset=utf-8')
  res.setHeader('Content-Disposition','attachment; filename="chat.txt"')
  res.setHeader('Cache-Control','no-store')
  res.write('\uFEFF')
  for(const row of db.prepare('SELECT at,name,body FROM room_chat WHERE room=? ORDER BY seq').iterate(id)){
   res.write('['+new Date(row.at).toISOString()+'] '+row.name+'\r\n'+row.body+'\r\n\r\n')
  }
  return res.end()
 }
 if(cmd==='chat-set'){
  if(!g.host)fail(403)
  const chat=space.chat??={rev:0}
  if(args.clear===true){
   if(!scope)db.prepare('DELETE FROM room_chat WHERE room=?').run(id)
   chat.cleared=Date.now()
  }
  else if(typeof args.locked==='boolean'){setChatGate(id,args.locked);chat.locked=args.locked}
  else fail(400)
  chat.rev++
  return send(chat)
 }
 if(cmd==='chat-check')return send(space.chat||{})
 if(cmd==='camera-order'){
  if(!g.host)fail(403)
  const {main,hosts}=args
  if(!Array.isArray(main)||!Array.isArray(hosts))fail(400)
  const ids=[...main,...hosts]
  if(ids.length>500||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(x)))fail(400)
  return send(space.cameras={main,hosts,rev:(space.cameras?.rev||0)+1})
 }
 if(cmd==='note-write'||cmd==='note-open'){
  if(!scope&&!g.rights.notes)fail(403)
  if(cmd==='note-open'){space.noteOpen=Date.now();return send({})}
  const {runs,rev}=args
  if(!Array.isArray(runs)||runs.length>800||JSON.stringify(runs).length>60000)fail(400)
  if(rev!==(space.memo?.rev||0))fail(409)
  const safe=runs.map(({text,b,i,u,color,font,url})=>{
   if(typeof text!=='string'||text.length>16000)fail(400)
   return {text,b:!!b,i:!!i,u:!!u,color:typeof color==='string'&&/^#[a-f0-9]{6}$/i.test(color)?color:'',
    font:['MeetUI','Arial','Tahoma','Georgia','monospace'].includes(font)?font:'MeetUI',url:url?safeLink(url):''}
  })
  const memo={runs:safe,rev:rev+1}
  if(!scope)db.prepare('INSERT OR REPLACE INTO room_notes VALUES(?,?)').run(id,JSON.stringify(memo))
  space.memo=memo
  return send(memo)
 }
 if(cmd==='layout-list'||cmd==='layout-add'){
  if(!g.host||scope)fail(403)
  if(cmd==='layout-add'){
   const title=textField(args.title,64)
   const mode=db.prepare('SELECT coalesce(max(mode),4)+1 n FROM room_layouts WHERE room=? AND mode>=5').get(id).n
   if(mode>=105||db.prepare('SELECT 1 FROM room_layouts WHERE room=? AND title=? COLLATE NOCASE').get(id,title))fail(409)
   const blank={mode,title,boxes:Array(10).fill(null),order:Array(10).fill(2)}
   db.prepare('INSERT INTO room_layouts VALUES(?,?,?,?)').run(id,mode,title,JSON.stringify(blank))
   return send(blank)
  }
  return send(db.prepare('SELECT data FROM room_layouts WHERE room=? ORDER BY mode').all(id).map(x=>JSON.parse(x.data)))
 }

 const files=()=>[...library.values()].filter(f=>f.room===id&&f.version===g.version&&f.until>Date.now())
 if(cmd==='ending-read')return send(g.ending||null)
 if(cmd==='ending'){
  if(!g.host)fail(403)
  const ending=args.cancel?null:{message:textField(args.message),url:args.url?safeLink(args.url):''}
  if(ending&&lobby.chat?.locked){setChatGate(base,false);lobby.chat.locked=false;lobby.chat.rev++}
  if(ending&&active.get(base)?.stored){
   const file=active.get(base)
   file.playing=false;file.time=0;file.free=false
  }
  for(const peer of grants.values())if(peer.room===base&&peer.version===g.version)peer.ending=ending
  return send(ending)
 }
 if(cmd==='download'||cmd==='file-remove'){
  const item=files().find(x=>x.key===args.key)
  if(!item)fail(404)
  if(cmd==='file-remove'){
   if(!g.host&&item.owner!==token)fail(403)
   clear(library,item.key);return send({})
  }
  res.setHeader('Content-Type','application/octet-stream')
  res.setHeader('Content-Disposition','attachment')
  res.setHeader('X-Content-Type-Options','nosniff')
  const stream=createReadStream(join(item.dir,'file'))
  stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());return stream.pipe(res)
 }
 if(cmd==='resources'){
  const op=args.op
  if(op==='entry'||op==='title'){
   if(!g.host)fail(403)
   if(op==='title')space.title=textField(args.text,100)
   else space.locked=args.locked===true
  }else if(op==='ask'||op==='team'){
   if(op==='team'&&!g.write)fail(403)
   const list=op==='ask'?space.questions:space.team
   list.push({id:key(),name:g.name,text:textField(args.text)})
   if(list.length>100)list.shift()
  }else if(op){
   if(!canShare)fail(403)
   if(op==='link'){
    if(space.links.length>=40)fail(409)
    space.links.push({id:key(),url:safeLink(args.url),text:textField(args.text,160)})
   }else if(op==='unlink')space.links=space.links.filter(x=>x.id!==args.id)
   else if(op==='answer'){
    const q=space.questions.find(x=>x.id===args.id)
    if(!q)fail(404)
    q.answer=textField(args.text)
   }else fail(400)
  }
  return send({title:space.title,slug:(r.owner?r.owner+'/':'')+(r.slug||base),locked:space.locked,links:space.links,questions:space.questions,
   team:g.write?space.team:[],files:files().map(x=>({key:x.key,name:x.name,size:x.size,mine:x.owner===token}))})
 }
 if(cmd==='web-panel'){
 const panels=space.panels??=[]
 if(args.op){
 const panel=panels.find(x=>x.id===args.id)
 if(args.op==='add'){
 if(!canShare||!scope&&!g.rights.documents||panels.length>=8)fail(403)
 const offset=panels.length%6*3
 panels.push({id:key(),owner:g.member,url:safeLink(args.url),box:[4+offset,4+offset,56,60]})
 }else{
 if(!panel||!g.host&&panel.owner!==g.member&&!(scope&&args.op==='move'))fail(403)
 if(args.op==='remove')panels.splice(panels.indexOf(panel),1)
 else if(args.op==='url')panel.url=safeLink(args.url)
 else if(args.op==='move'){
 const b=args.box
 if(!Array.isArray(b)||b.length!==4||!b.every(n=>Number.isFinite(n)&&n>=0&&n<=100)||b[2]<5||b[3]<5||b[0]+b[2]>100.01||b[1]+b[3]>100.01)fail(400)
 panel.box=b
 }else fail(400)
 }
 }
 return send(panels)
 }
 if(cmd==='board-view'){
  const {room,x,y,w,h,locked}=args
  if(typeof room!=='string'||!room||room.length>200)fail(400)
  if(locked!==undefined){
   if(!g.host)fail(403)
   if(typeof locked!=='boolean'||![x,y,w,h].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e9)||w<=0||h<=0)fail(400)
   space.boardView={room,x,y,w,h,locked}
  }
  return send(space.boardView?.room===room?space.boardView:null)
 }
 if(cmd==='layout'){
  if(!g.host&&!scope)fail(403)
  const {mode,boxes,order}=args
  if(!Number.isInteger(mode)||mode<0||mode>104||!Array.isArray(boxes)||![9,10].includes(boxes.length)||
   !boxes.every(b=>b===null||Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=-0.001&&v<=100.001)&&b[2]>0&&b[3]>0&&b[0]+b[2]<=100.01&&b[1]+b[3]<=100.01)||
   !Array.isArray(order)||order.length!==boxes.length||!order.every(n=>Number.isInteger(n)&&n>=0&&n<=160))fail(400)
  const title=mode>=5?db.prepare('SELECT title FROM room_layouts WHERE room=? AND mode=?').get(id,mode)?.title:''
  if(mode>=5&&!title)fail(400)
  const layout={mode,title,boxes,order,rev:(layouts.get(id)?.rev||0)+1,version:g.version,until:g.until}
  if(!scope){
   const snapshot=JSON.stringify({mode,title,boxes,order,rev:layout.rev})
   db.exec('BEGIN')
   try{
    db.prepare('INSERT INTO workspace(room,layout) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET layout=excluded.layout').run(id,snapshot)
    db.prepare('INSERT OR REPLACE INTO room_layouts VALUES(?,?,?,?)').run(id,mode,title,snapshot)
    db.exec('COMMIT')
   }catch(error){db.exec('ROLLBACK');throw error}
  }
  layouts.set(id,layout)
  return send({rev:layout.rev})
 }
 if(['rights','rights-set','board-request','screen-request','reaction','reaction-lock'].includes(cmd)){
  if(typeof args.endpoint==='string'&&/^[a-z0-9_-]{1,100}$/i.test(args.endpoint))g.endpoint=args.endpoint
  const peers=[...grants.values()].filter(x=>x.room===base&&x.version===g.version&&x.until>Date.now()&&(!scope||group.members.has(x.member)))
  let policy=reactionPolicies.get(id)
  if(!policy||policy.version!==g.version)policy={version:g.version,locked:new Set()}
  if(cmd==='reaction-lock'){
   if(!g.host)fail(403)
   if(!reactions.has(args.key)||typeof args.locked!=='boolean')fail(400)
   if(args.locked){
    policy.locked.add(args.key)
    for(const x of peers)if(x.reaction===args.key)x.reaction=''
   }else policy.locked.delete(args.key)
   policy.until=g.until;reactionPolicies.set(id,policy)
  }
  if(cmd==='reaction'){
   if(args.key!==''&&!reactions.has(args.key))fail(400)
   if(policy.locked.has(args.key))fail(403)
   g.reaction=args.key
  }
  if(cmd==='rights-set'){
   if(!g.host)fail(403)
   const {targets,permission,enabled}=args
   if(!Array.isArray(targets)||!targets.length||typeof enabled!=='boolean'||![...capabilities,'presenter'].includes(permission))fail(400)
   const ids=new Set(targets),selected=peers.filter(x=>ids.has(x.member)&&!x.host)
   if(selected.length!==ids.size)fail(409)
   for(const x of selected){
    if(permission==='desktop'||permission==='presenter')x.screenUntil=0
    if(permission==='presenter'){
     x.write=enabled
     for(const k of capabilities)x.rights[k]=enabled||x.defaults[k]
    }else x.rights[permission]=enabled
    if(!x.rights.board)x.boardRequest=0
    if(!x.rights.documents){
     for(const map of [pending,active]){
      if(grants.get(map.get(id)?.owner)===x)clear(map,id)
     }
    }
   }
  }
  if(cmd==='board-request'){
   if(!scope&&!g.rights.board)fail(403)
   g.boardRequest=Date.now()
  }
  if(cmd==='screen-request'){
   if(g.rights.desktop)fail(409)
   if(!(g.screenUntil>Date.now()))g.screenUntil=Date.now()+120000
  }
  const members={},layout=layouts.get(id)
  for(const x of peers)members[x.member]={originalHost:x.originalHost,role:x.host?'host':x.write?'presenter':'participant',rights:scope?{...x.rights,desktop:true,board:true,notes:true,documents:true,audio:true,video:true}:x.rights,endpoint:x.endpoint,
   reaction:x.reaction||'',requestName:g.host&&x.screenUntil>Date.now()?x.name:undefined,screenRequested:(x===g||g.host)&&x.screenUntil>Date.now()}
  return send({memo:space.memo,chat:space.chat,cameras:space.cameras,noteOpen:space.noteOpen,panels:space.panels||[],self:g.member,members,title:space.title,locked:[...policy.locked],layout:layout&&(!scope||layout.version===g.version&&layout.until>Date.now())?layout:null,boardRequest:g.host?Math.max(0,...peers.map(x=>x.boardRequest||0)):0})
 }
 if(cmd.startsWith('poll-'))return send(survey(cmd,scope?{...g,room:id,write:true}:g,token,args))
 if(!scope&&cmd==='status'&&active.get(id)?.until<Date.now())clear(active,id)
 if(!scope&&cmd==='status'&&!active.has(id)){
 const saved=db.prepare('SELECT data FROM assets a JOIN workspace w ON a.id=w.asset WHERE w.room=? AND a.room=w.room').get(id)
 if(saved)selectAsset(id,JSON.parse(saved.data),null)
 }
 const f=active.get(id),p=pending.get(id),mine=f?.owner===token
 if(cmd==='status'){
 if(!f||f.until<Date.now())return send(null)
 if(mine||f.stored)f.until=Date.now()+90000
 return send({key:f.key,mine,docs:f.docs,free:!!f.free,view:f.view??1,scroll:f.scroll||0,pan:f.pan||0,marks:f.marks?.[f.page]||[],name:f.name,type:f.type,page:f.page,pages:f.pages,playing:f.playing,
 rate:f.rate||1,time:(f.time||0)+(f.playing?(Date.now()-f.at)*(f.rate||1)/1000:0)})
 }
 if(cmd==='view'){
 if(!f||f.key!==args.key||f.until<Date.now())fail(404)
 const page=args.page??f.page
 if(!Number.isInteger(page)||page<1||page>f.pages)fail(400)
 if(page!==f.page&&!f.free&&!mine&&!g.host)fail(403)
 const file=join(f.dir,f.docs?'page-'+page+'.jpg':'file')
 const info=lstatSync(file)
 if(!info.isFile())fail(404)
 res.setHeader('Content-Type',f.type)
 res.setHeader('Content-Length',info.size)
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox")
 const stream=createReadStream(file)
 stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());return stream.pipe(res)
 }
 if(!scope&&!g.rights.documents)fail(403)
 if(!scope&&cmd==='assets')return send(assets(id))
 if(!scope&&['asset-open','asset-remove','asset-get'].includes(cmd)){
 const item=assets(id).find(x=>x.key===args.key)
 if(!item)fail(404)
 if(cmd==='asset-open'){selectAsset(id,item,token);return send({})}
 if(!management)fail(403)
 if(cmd==='asset-remove'){
 if(f?.key===item.key)clear(active,id)
 db.prepare('UPDATE workspace SET asset=NULL WHERE room=? AND asset=?').run(id,item.key)
 db.prepare('DELETE FROM assets WHERE id=?').run(item.key)
 discard(item.key);return send({})
 }
 res.setHeader('Content-Type','application/octet-stream')
 res.setHeader('Content-Disposition','attachment')
 const stream=createReadStream(join(vault,item.key,'file'))
 stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());return stream.pipe(res)
 }
 if(cmd==='start'){
 const ext=String(args.name).split('.').pop().toLowerCase()
 if(!Object.hasOwn(types,ext)&&!docs.includes(ext))fail(415)
 if(!Number.isInteger(args.size)||args.size<1||args.size>100*1024*1024)fail(413)
 if(p&&p.owner!==token&&(!g.host||management||p.management)&&p.until>Date.now())fail(409)
 clear(pending,id)
 const persist=!scope&&(!!management||!args.download)
 if(persist)checkSpace(r.owner||'',args.size)
 const k=key(),dir=join(persist&&!docs.includes(ext)?vault:root,k)
 mkdirSync(dir,{recursive:true,mode:0o700})
 pending.set(id,{account:persist?r.owner||'':undefined,management:!!management,owner:token,room:id,version:g.version,download:!management&&args.download===true,dir,key:k,ext,name:String(args.name).slice(0,128),size:args.size,n:0,docs:docs.includes(ext),
 type:types[ext]||'image/jpeg',page:1,pages:1,time:0,playing:false,until:Date.now()+180000})
 return send({key:k})
 }
 if(cmd==='chunk'||cmd==='finish'){
 if(!p||p.owner!==token||req.headers['x-meet-file']!==p.key)fail(409)
 if(cmd==='chunk'){
 if(p.processing||Number(req.headers['x-meet-offset'])!==p.n||!size||p.n+size>p.size)fail(409)
 appendFileSync(join(p.dir,'file'),data);p.n+=size;p.until=Date.now()+180000;return send({n:p.n})
 }
 if(p.n!==p.size)fail(409)
 if(p.download){
  if(files().reduce((sum,f)=>sum+f.size,p.size)>500*1024*1024){clear(pending,id);fail(413)}
  pending.delete(id);p.until=g.until;library.set(p.key,p);return send({ready:true})
 }
 if(p.docs){
 if(!p.processing){
 if(p.account!==undefined){
 const folder=join(vault,p.key)
 mkdirSync(folder,{recursive:true,mode:0o700})
 copyFileSync(join(p.dir,'file'),join(folder,'file'))
 }
 renameSync(join(p.dir,'file'),join(p.dir,'source.'+p.ext));p.processing=true}
 if(existsSync(join(p.dir,'error'))){clear(pending,id);fail(422)}
 if(!existsSync(join(p.dir,'done')))return send({wait:true})
 p.pages=Number(readFileSync(join(p.dir,'done'),'utf8'))
 if(!Number.isInteger(p.pages)||p.pages<1||p.pages>200){clear(pending,id);fail(422)}
 }
 if(p.account!==undefined){
 let item
 try{item=saveAsset(p)}catch(e){clear(pending,id);throw e}
 if(!p.management)selectAsset(id,item,token)
 return send({ready:true})
 }
 clear(active,id);pending.delete(id);p.until=Date.now()+90000;active.set(id,p);return send({ready:true})
 }
 if(!f||f.key!==args.key||!mine&&!g.host)fail(403)
 if(cmd==='stop'){if(f.stored)selectAsset(id,null);else clear(active,id);return send({})}
 if(cmd==='control'){
  if(args.onPage!==undefined&&args.onPage!==f.page)fail(409)
  if(typeof args.free==='boolean')f.free=args.free
  if(args.view==='width'||Number.isFinite(args.view)&&args.view>=.25&&args.view<=5)f.view=args.view
  if(Number.isFinite(args.scroll))f.scroll=Math.max(0,Math.min(1,args.scroll))
  if(Number.isFinite(args.pan))f.pan=Math.max(0,Math.min(1,args.pan))
  if(f.docs){
  if(args.clear&&f.marks)delete f.marks[f.page]
  if(args.undo)f.marks?.[f.page]?.pop()
  if(args.mark){
   const {x,y,text,shape,points}=args.mark
   if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||typeof text!=='string'||text.length>160)fail(400)
   if(shape!==undefined&&(!['line','rect','ellipse','pen'].includes(shape)||!Array.isArray(points)||
     points.length<2||points.length>200||points.length%2||!points.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))fail(400)
   f.marks??={}
   const marks=f.marks[f.page]??=[]
   marks.push(shape?{x,y,text:'',shape,points}:{x,y,text})
   if(marks.length>40)marks.shift()
  }
 }
 if(Number.isInteger(args.page)&&args.page>=1&&args.page<=f.pages){f.page=args.page;f.scroll=f.pan=0}
 if(Number.isFinite(args.time)&&args.time>=0){
 f.time=args.time;f.playing=args.playing===true;f.at=Date.now()
 if(Number.isFinite(args.rate)&&args.rate>=.25&&args.rate<=4)f.rate=args.rate
 }
 return send({})
 }
 fail(400)
}

