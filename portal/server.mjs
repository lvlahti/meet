import './settings.js'
import {content,grant,entryLocked} from './content.mjs'
import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scrypt,timingSafeEqual,createHmac} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync} from 'node:fs'
const env=process.env, origin=env.ORIGIN||'http://localhost:3100', secure=origin.startsWith('https:')
const fail=(status=400)=>{throw Object.assign(new Error(),{status})}
const check=x=>x||fail()
const random=()=>randomBytes(24).toString('hex')
const hash=async(p,s=random())=>s+':'+(await promisify(scrypt)(p,s,64)).toString('hex')
const verify=async(p,h)=>timingSafeEqual(Buffer.from(await hash(p,h.slice(0,48))),Buffer.from(h))
import {statfsSync,statSync} from 'node:fs'
const dbPath=env.DB||'meet.sqlite'
const db=new DatabaseSync(dbPath)
db.exec('CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS admin(hash TEXT)')
let admin=db.prepare('SELECT hash FROM admin').get()?.hash
if(!admin||process.argv.includes('--reset')){
 if(!env.ADMIN_PASSWORD||env.ADMIN_PASSWORD.length<12)throw Error('Set ADMIN_PASSWORD (12+ characters)')
 admin=await hash(env.ADMIN_PASSWORD)
 db.exec('BEGIN; DELETE FROM admin')
 db.prepare('INSERT INTO admin VALUES(?)').run(admin)
 db.exec('COMMIT')
}
if(process.argv.includes('--reset'))process.exit()
const sessions=new Map(), attempts=new Map()
setInterval(()=>{for(const m of [sessions,attempts])for(const [k,v] of m)if(v.exp<Date.now())m.delete(k)},60000).unref()
const read=id=>JSON.parse(db.prepare('SELECT data FROM rooms WHERE id=?').get(id)?.data||'null')
const clean=r=>({...r,password:!!r.password,users:r.users.map(({name,role})=>({name,role}))})
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS room_slug ON rooms(json_extract(data,'$.slug')) WHERE json_extract(data,'$.slug') != ''")
db.exec('CREATE TABLE IF NOT EXISTS visits(room TEXT,at INTEGER,role TEXT,guest INTEGER); CREATE INDEX IF NOT EXISTS room_visits ON visits(room,at)')
db.exec('CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
const defaults=()=>JSON.parse(db.prepare('SELECT data FROM preferences WHERE id=1').get()?.data||'null')||{config:MeetSettings.initial,guest:false,version:'initial'}
function mergeSettings(base,override){
 const merged={...base,...override}
 const low='desktopSharingFrameRate.min',high='desktopSharingFrameRate.max'
 if(merged[low]>merged[high]){
  if(low in override)merged[high]=merged[low]
  else merged[low]=merged[high]
 }
 return MeetSettings.normalize(merged)
}
const settings=readFileSync('settings.js')
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
function ticket(r,user,member){
 const domain=env.JITSI_DOMAIN,secret=env.JWT_APP_SECRET
 if(!domain||!secret||secret.length<32||!env.JWT_APP_ID)return null
 const now=Math.floor(Date.now()/1000)
 const data=enc({alg:'HS256',typ:'JWT'})+'.'+enc({iss:env.JWT_APP_ID,aud:'jitsi',sub:env.JWT_SUB||domain,room:r.id,iat:now,exp:now+3600,context:{user:{id:member,name:user.name,classRole:user.role,affiliation:user.role==='host'?'owner':'member',moderator:user.role==='host'?'true':'false'}}})
 return {domain,jwt:data+'.'+createHmac('sha256',secret).update(data).digest('base64url')}
}
const demo=readFileSync('index.html'),options=readFileSync('options.js')
const html=readFileSync('portal.html'),font=readFileSync('Vazirmatn.woff2')
let yekan=font
try{yekan=readFileSync('IRANYekanXVF.woff2')}catch(e){if(e.code!=='ENOENT')throw e}
const branding=new Map([
 ['/meet.svg',['image/svg+xml',readFileSync('meet.svg')]],
 ['/meet-brand.js',['text/javascript; charset=utf-8',readFileSync('meet-brand.js')]],
 ['/meet-icon.png',['image/png',Buffer.from(readFileSync('meet-icon.b64','ascii'),'base64')]],
 ['/manifest.json',['application/manifest+json',readFileSync('meet-manifest.json')]]
])
branding.set('/favicon.ico',branding.get('/meet-icon.png'))
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Referrer-Policy','no-referrer')
 const send=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))}
 try{
 const path=req.url
 if(req.method==='GET'){
 if(branding.has(path)){const [type,file]=branding.get(path);res.setHeader('Content-Type',type);return res.end(file)}
 if(path==='/settings.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(settings)}
 if(path==='/demo'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(demo)}
 if(path==='/options.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(options)}
 if(path==='/IRANYekanXVF.woff2'){res.setHeader('Content-Type','font/woff2');return res.end(yekan)}
 if(path==='/Vazirmatn.woff2'){res.setHeader('Content-Type','font/woff2');return res.end(font)}
 if(!/^\/(admin\/?|class\/[a-zA-Z0-9._-]+)?$/.test(path))fail(404)
 res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html)
 }
 if(req.method==='POST'&&path==='/info'&&req.headers.origin===origin&&req.headers['x-meet-action'])return await content(req,res,read,send)
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')fail(403)
 let raw='';req.setEncoding('utf8')
 for await(const part of req){raw+=part;check(raw.length<65536)}
 const b=JSON.parse(raw),sid=req.headers.cookie?.match(/(?:^|; )meet=([a-f0-9]+)/)?.[1]
 const id=typeof b.id==='string'?b.id:'',r=read(id)
 if(path==='/info'){
  let room=r||JSON.parse(db.prepare("SELECT data FROM rooms WHERE json_extract(data,'$.slug')=?").get(id.toLowerCase())?.data||'null')
  // Title fallback is restricted to a signed-in administrator. Random links stay private.
  if(!room&&sessions.get(sid)?.exp>Date.now()){
   const matches=db.prepare("SELECT data FROM rooms WHERE lower(json_extract(data,'$.name'))=? LIMIT 2").all(id.toLowerCase())
   if(matches.length===1)room=JSON.parse(matches[0].data)
  }
  if(!room||!id)fail(404)
  return send({id:room.id,name:room.name,guest:room.guest,password:!!room.password,active:room.active!==false})
 }
 const manager=sessions.get(sid)?.exp>Date.now()
 if(['/login','/join'].includes(path)){
 const ip=secure?req.headers['x-forwarded-for']?.split(',').at(-1):req.socket.remoteAddress
 let a=attempts.get(ip)
 if(!a||a.exp<Date.now())attempts.set(ip,a={n:0,exp:Date.now()+60000})
 if(++a.n>30)fail(429)
 if(path==='/login'){
 if(!await verify(b.password,admin))fail(403)
 const token=random();sessions.set(token,{exp:Date.now()+8*3600000})
 res.setHeader('Set-Cookie','meet='+token+'; Path=/; HttpOnly; SameSite=Strict'+(secure?'; Secure':''))
 return send({})
 }
 if(!r)fail(404)
 if(r.active===false)fail(423)
 const issue=u=>{
  if(u.role!=='host'&&entryLocked(r))fail(423)
  const member=randomBytes(16).toString('hex'),video=ticket(r,u,member)
  if(video)db.prepare('INSERT INTO visits VALUES (?,?,?,?)').run(id,Date.now(),u.role,Number(b.guest===true&&!b.manager))
  const config=mergeSettings(defaults().config,r.config)
  return send({role:u.role,access:video?grant(r,u.role,config,member,u.name):null,displayName:u.name,name:r.name,config,video})
 }
 if(b.manager===true){
  if(!manager)fail(401)
  return issue({name:'Meet Admin',role:'host'})
 }
 const name=typeof b.name==='string'?b.name.trim():''
 if(!name||name.length>64||b.guest===true&&!r.guest)fail(403)
 const u=b.guest===true?{name,role:'participant'}:r.users.find(x=>x.name===name)
 if(!u||u.password&&(typeof b.password!=='string'||!await verify(b.password,u.password)))fail(403)
 if(r.password&&(typeof b.roomPass!=='string'||!await verify(b.roomPass,r.password)))fail(412)
 if(read(id)?.version!==r.version)fail(409)
 return issue(u)
 }
 if(!(sessions.get(sid)?.exp>Date.now()))fail(401)
 if(path==='/logout'){sessions.delete(sid);return send({})}
 if(path==='/list'&&b.overview===true){
  const disk=statfsSync(dbPath)
  const classes=db.prepare('SELECT data FROM rooms').all().map(x=>JSON.parse(x.data))
  return send({domain:new URL(origin).host,total:classes.length,active:classes.filter(r=>r.active!==false).length,
   guests:classes.filter(r=>r.guest).length,accounts:classes.reduce((n,r)=>n+r.users.length,0),
   visits:db.prepare('SELECT count(*) AS n FROM visits').get().n,
   size:statSync(dbPath).size,capacity:disk.blocks*disk.bsize,free:disk.bavail*disk.bsize})
 }
 if(path==='/list'&&b.preferences===true)return send(defaults())
 if(path==='/save'&&b.preferences===true){
  if(b.version!==defaults().version)fail(409)
  const value={config:MeetSettings.normalize(b.config),guest:b.guest===true,version:random()}
  db.prepare('INSERT OR REPLACE INTO preferences VALUES(1,?)').run(JSON.stringify(value))
  return send(value)
 }
 if(path==='/list'&&b.history){
  if(!r)fail(404)
  return send(db.prepare('SELECT at,role,guest FROM visits WHERE room=? ORDER BY at DESC LIMIT 100').all(id))
 }
 if(path==='/save'&&b.remove===true){
  if(!r||r.version!==b.version)fail(409)
  db.exec('BEGIN')
  try{db.prepare('DELETE FROM visits WHERE room=?').run(id);db.prepare('DELETE FROM rooms WHERE id=?').run(id);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  return send({})
 }
 if(path==='/list')return send(db.prepare('SELECT data FROM rooms ORDER BY rowid DESC').all().map(x=>clean(JSON.parse(x.data))))
 if(path!=='/save')fail(404)
 check(!id||r);check(b.name.trim()&&b.name.length<=100&&Array.isArray(b.users)&&b.users.length<=100)
 const slug=(b.slug||'').trim().toLowerCase()
 check(!slug||/^[a-z0-9][a-z0-9._-]{1,39}$/.test(slug))
 const config=MeetSettings.normalize(b.config)
 const users=[]
 for(const u of b.users){
 const name=u.name.trim(),old=r?.users.find(x=>x.name===name)
 check(name&&name.length<=64&&!users.some(x=>x.name===name)&&['host','presenter','participant'].includes(u.role))
 check(u.password?u.password.length>=10:old)
 users.push({name,role:u.role,password:u.password?await hash(u.password):old.password})
 }
 if(slug&&db.prepare("SELECT 1 FROM rooms WHERE json_extract(data,'$.slug')=? AND id<>?").get(slug,id))fail(422)
 const room={slug,active:b.active!==false,created:r?r.created||null:Date.now(),updated:Date.now(),id:id||random(),version:random(),name:b.name.trim(),users,guest:b.guest===true,password:b.clear?'':b.password?await hash(b.password):r?.password||'',config}
 if(id&&read(id).version!==b.version)fail(409)
 db.prepare('INSERT OR REPLACE INTO rooms VALUES(?,?)').run(room.id,JSON.stringify(room))
 send(clean(room))
 }catch(e){res.statusCode=e.status||400;res.end('{}')}
}).listen(Number(new URL(origin).port||3100),env.BIND||'127.0.0.1',()=>console.log(origin+'/admin'))
