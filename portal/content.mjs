import {readFileSync,mkdirSync,existsSync,appendFileSync,rmSync,createReadStream,renameSync,lstatSync,readdirSync} from 'node:fs'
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
const capabilities=['audio','video','desktop','documents','board']
export function grant(room,role,config={},member=key()){
 const defaults=Object.fromEntries(capabilities.map(k=>[k,config['rights.'+k]===true]))
 const rights=Object.fromEntries(capabilities.map(k=>[k,role!=='participant'||defaults[k]]))
 const token=key()
 grants.set(token,{member,defaults,rights,room:room.id,version:room.version,polls:!config.disablePolls,write:['host','presenter'].includes(role),host:role==='host',until:Date.now()+3600000})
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
 if(file){map.delete(id);rmSync(file.dir,{recursive:true,force:true})}
}
setInterval(()=>{
 for(const [id,p] of polls)if(p.until<Date.now())polls.delete(id)
 for(const [k,v] of grants)if(v.until<Date.now())grants.delete(k)
 for(const m of [active,pending])for(const [id,f] of m)if(f.until<Date.now())clear(m,id)
},15000).unref()
export async function content(req,res,read,send){
 const token=req.headers['x-meet-access'],g=grants.get(token)
 if(!g||g.until<Date.now())fail(403)
 const id=g.room,r=read(id)
 if(!r||r.active===false||r.version!==g.version)fail(403)
 const cmd=req.headers['x-meet-action']
 const parts=[];let size=0
 for await(const chunk of req){size+=chunk.length;if(size>768*1024)fail(413);parts.push(chunk)}
 const data=Buffer.concat(parts)
 const args=cmd==='chunk'?{}:JSON.parse(data.toString())
 if(cmd==='rights'||cmd==='rights-set'||cmd==='board-request'||cmd==='screen-request'){
  const peers=[...grants.values()].filter(x=>x.room===id&&x.version===g.version&&x.until>Date.now())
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
   if(!g.rights.board)fail(403)
   g.boardRequest=Date.now()
  }
  if(cmd==='screen-request'){
   if(g.rights.desktop)fail(409)
   if(!(g.screenUntil>Date.now()))g.screenUntil=Date.now()+120000
  }
  const members={}
  for(const x of peers)members[x.member]={role:x.host?'host':x.write?'presenter':'participant',rights:x.rights,
   screenRequested:(x===g||g.host)&&x.screenUntil>Date.now()}
  return send({self:g.member,members,boardRequest:g.host?Math.max(0,...peers.map(x=>x.boardRequest||0)):0})
 }
 if(cmd.startsWith('poll-'))return send(survey(cmd,g,token,args))
 const f=active.get(id),p=pending.get(id),mine=f?.owner===token
 if(cmd==='status'){
 if(!f||f.until<Date.now())return send(null)
 if(mine)f.until=Date.now()+90000
 return send({key:f.key,mine,name:f.name,type:f.type,page:f.page,pages:f.pages,playing:f.playing,
 time:f.time+(f.playing?(Date.now()-f.at)/1000:0)})
 }
 if(cmd==='view'){
 if(!f||f.key!==args.key||f.until<Date.now())fail(404)
 const file=join(f.dir,f.docs?'page-'+f.page+'.jpg':'file')
 const info=lstatSync(file)
 if(!info.isFile())fail(404)
 res.setHeader('Content-Type',f.type)
 res.setHeader('Content-Length',info.size)
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox")
 const stream=createReadStream(file)
 stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());return stream.pipe(res)
 }
 if(!g.rights.documents)fail(403)
 if(cmd==='start'){
 const ext=String(args.name).split('.').pop().toLowerCase()
 if(!Object.hasOwn(types,ext)&&!docs.includes(ext))fail(415)
 if(!Number.isInteger(args.size)||args.size<1||args.size>100*1024*1024)fail(413)
 if(p&&p.owner!==token&&!g.host)fail(409)
 clear(pending,id)
 const k=key(),dir=join(root,k)
 mkdirSync(dir,{recursive:true,mode:0o700})
 pending.set(id,{owner:token,dir,key:k,ext,name:String(args.name).slice(0,128),size:args.size,n:0,docs:docs.includes(ext),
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
 if(p.docs){
 if(!p.processing){renameSync(join(p.dir,'file'),join(p.dir,'source.'+p.ext));p.processing=true}
 if(existsSync(join(p.dir,'error'))){clear(pending,id);fail(422)}
 if(!existsSync(join(p.dir,'done')))return send({wait:true})
 p.pages=Number(readFileSync(join(p.dir,'done'),'utf8'))
 if(!Number.isInteger(p.pages)||p.pages<1)fail(422)
 }
 clear(active,id);pending.delete(id);p.until=Date.now()+90000;active.set(id,p);return send({ready:true})
 }
 if(!f||f.key!==args.key||!mine&&!g.host)fail(403)
 if(cmd==='stop'){clear(active,id);return send({})}
 if(cmd==='control'&&mine){
 if(Number.isInteger(args.page)&&args.page>=1&&args.page<=f.pages)f.page=args.page
 if(Number.isFinite(args.time)&&args.time>=0){f.time=args.time;f.playing=args.playing===true;f.at=Date.now()}
 return send({})
 }
 fail(400)
}

