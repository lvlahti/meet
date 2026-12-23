import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {mkdtempSync,unlinkSync,rmdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=mkdtempSync(join(tmpdir(),'meet-')),DB=join(dir,'test.sqlite'),origin='http://localhost:3186',password='test-credentials-123'
let child,cookie=''
async function start(){
 child=spawn(process.execPath,['server.mjs'],{env:{...process.env,MEET_EXCHANGE:dir,DB,ORIGIN:origin,BIND:'127.0.0.1',ADMIN_PASSWORD:password,JWT_APP_ID:'meet',JWT_APP_SECRET:'x'.repeat(48),JITSI_DOMAIN:'example.org'},stdio:['ignore','pipe','inherit']})
 await once(child.stdout,'data')
}
async function stop(){const end=once(child,'exit');child.kill();await end}
async function post(path,b={},status=200){
 const res=await fetch('http://127.0.0.1:3186/'+path,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(b)})
 assert.equal(res.status,status,path)
 if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
 return res.json()
}
try{
 await start()
 for(const path of ['/admin','/class/design-01','/demo']){
  const html=await (await fetch(origin.replace('localhost','127.0.0.1')+path)).text()
  assert.match(html,/src="\/meet-brand\.js"/)
 }
 for(const path of ['/meet.svg','/meet-brand.js','/manifest.json','/favicon.ico','/meet-icon.png']){
  const response=await fetch(origin.replace('localhost','127.0.0.1')+path)
  assert.equal(response.status,200)
  if(path.endsWith('.json'))assert.equal((await response.json()).name,'دیدار ابری')
  else if(path.endsWith('.svg'))assert.match(await response.text(),/#light:target/)
  else if(path.endsWith('.js'))assert.match(await response.text(),/window.meetBrand/)
  else assert.equal(Buffer.from(await response.arrayBuffer()).readUInt32BE(16),512)
 }
 for(const path of ["/admin","/demo","/options.js","/Vazirmatn.woff2"]){const r=await fetch("http://127.0.0.1:3186"+path);assert.equal(r.status,200);await r.arrayBuffer()}
 await post('list',{overview:true},401)
 await post('list',{},401);await post('login',{password})
 const room=await post('save',{name:'آزمون',users:[{name:'test',role:'host',password},{name:'second',role:'participant',password}],slug:'design-01',config:{prejoin:true,'tileView.numberOfVisibleTiles':16,'lobby.enableChat':false},password})
 assert.equal((await post('info',{id:'design-01'})).id,room.id)
 await post('save',{name:'duplicate',users:[],slug:'design-01',config:{}},422)
 await post('save',{name:'bad',users:[],config:{bosh:'no'}},400)
 assert.equal((await post('join',{id:room.id,manager:true})).role,'host')
 const stats=await post('list',{overview:true})
 assert.equal(stats.total,1)
 assert.equal(stats.accounts,2)
 assert.equal(stats.visits,1)
 assert.ok(stats.capacity>=stats.free&&stats.size>0)
 const prior=cookie;cookie=''
 await post('join',{id:room.id,manager:true},401)
 cookie=prior
 const prefs=await post('list',{preferences:true})
 const changed=await post('save',{preferences:true,version:prefs.version,guest:true,config:{disableChat:true,'tileView.numberOfVisibleTiles':9}})
 await post('save',{preferences:true,version:prefs.version,config:{}},409)
 const effective=(await post('join',{id:room.id,manager:true})).config
 assert.equal(effective.disableChat,true)
 assert.equal(effective['tileView.numberOfVisibleTiles'],16)
 assert.equal((await post('list'))[0].config.disableChat,undefined)
 const auth={name:'test',password,id:room.id,roomPass:password}
 await post('join',{...auth,password:'bad'},403)
 await post('join',{...auth,roomPass:''},412)
 await post('join',{...auth,guest:true,name:'visitor'},403)
 assert.equal((await post('join',auth)).role,'host')
 room.users[1].role='presenter'
 await post('save',{...room,password:'',guest:true})
 await stop();await start()
 await post('login',{password})
 assert.equal((await post('list'))[0].users[1].role,'presenter')
 assert.equal((await post('join',{...auth,guest:true})).role,'participant')
 for(const [name,role] of [['test','owner'],['second','member']]){
  const {video}=await post('join',{...auth,name})
  const token=JSON.parse(Buffer.from(video.jwt.split('.')[1],'base64url'))
  assert.equal(token.room,room.id)
  assert.equal(token.context.user.affiliation,role)
 }
 assert.deepEqual(await post('list',{preferences:true}),changed)
 const modified=(await post('list'))[0]
 assert.equal(modified.config['tileView.numberOfVisibleTiles'],16)
 assert.ok((await post('list',{id:room.id,history:true})).length>0)
 const locked=await post('save',{...modified,password:'',active:false})
 await post('join',auth,423)
 await post('save',{id:locked.id,version:locked.version,remove:true})
 assert.equal((await post('list')).length,0)
 const sample=await post('save',{name:'mmd',users:[{name:'teacher',role:'host',password}],guest:true,config:{}})
 assert.equal((await post('info',{id:'mmd'})).id,sample.id)
 await post('logout')
 await post('info',{id:'mmd'},404)
 const participant=await post('join',{id:sample.id,guest:true,name:'مهدی'})
 assert.equal(participant.role,'participant')
 assert.ok(participant.video.jwt)
 assert.equal(participant.displayName,'مهدی')
 const teacher=await post('join',{id:sample.id,name:'teacher',password})
 async function share(access,action,data={},headers={},expected=200){
  const response=await fetch('http://127.0.0.1:3186/info',{method:'POST',headers:{origin,'x-meet-access':access,'x-meet-action':action,...headers},body:action==='chunk'?data:JSON.stringify(data)})
  assert.equal(response.status,expected,action)
  return (action==='view'||action==='download')&&expected===200?response.text():response.json()
 }
 await share('invalid','status',{},{},403)
 const {self,members}=await share(participant.access,'rights')
 assert.equal(self,JSON.parse(Buffer.from(participant.video.jwt.split('.')[1],'base64url')).context.user.id)
 assert.deepEqual(Object.values(members[self].rights),Array(5).fill(false))
 const groupHeaders={'x-meet-group':'team-a'}
 const rooms=[{id:'team-a',members:[self]},{id:'team-b',members:[]}]
 const link={op:'add',url:'https://example.org/file.mp4'}
 await share(participant.access,'web-panel',link,{},403)
 await share(teacher.access,'web-panel',{op:'add',url:'javascript:alert(1)'},{},400)
 await share(participant.access,'role',{member:self,role:'host'},{},403)
 for(const role of ['host','presenter','participant']){
 await share(teacher.access,'role',{member:self,role})
 assert.equal((await share(participant.access,'rights')).members[self].role,role)
 }
 await share(participant.access,'group-list',{rooms},{},403)
 await share(teacher.access,'group-list',{rooms})
 await share(participant.access,'rights',{},{},403)
 await share(participant.access,'rights',{}, {'x-meet-group':'team-b'},403)
 const [web]=await share(participant.access,'web-panel',link,groupHeaders)
 await share(participant.access,'web-panel',{op:'move',id:web.id,box:[10,10,70,70]},groupHeaders)
 assert.deepEqual((await share(participant.access,'rights',{},groupHeaders)).panels[0].box,[10,10,70,70])
 assert.equal((await share(teacher.access,'rights')).panels.length,0)
 const pcm=Buffer.alloc(8192).toString('base64')
 await share(participant.access,'announce',{pcm},groupHeaders,403)
 await share(teacher.access,'announce',{pcm})
 assert.equal((await share(participant.access,'listen',{},groupHeaders)).chunks[0].pcm,pcm)
 await share(teacher.access,'announce',{stop:true})
 assert.equal(await share(participant.access,'listen',{},groupHeaders),null)
 await share(participant.access,'start',{name:'team.pdf',size:1},groupHeaders)
 await share(teacher.access,'group-list',{rooms:[]})
 await share(participant.access,'rights',{},groupHeaders,403)
 await share(teacher.access,'group-list',{rooms})
 assert.equal((await share(participant.access,'rights',{},groupHeaders)).panels.length,0)
 await share(teacher.access,'group-list',{rooms:[]})
 const change={targets:[self],permission:'documents',enabled:true}
 await share(participant.access,'resources',{op:'entry',locked:true},{},403)
 await share(teacher.access,'resources',{op:'entry',locked:true})
 await post('join',{id:sample.id,guest:true,name:'locked-guest'},423)
 await share(teacher.access,'resources',{op:'entry',locked:false})
 await share(teacher.access,'resources',{op:'team',text:'private'})
 const question=await share(participant.access,'resources',{op:'ask',text:'question'})
 assert.deepEqual(question.team,[])
 await share(participant.access,'resources',{op:'answer',id:question.questions[0].id,text:'x'},{},403)
 await share(teacher.access,'resources',{op:'answer',id:question.questions[0].id,text:'reply'})
 assert.equal((await share(participant.access,'resources')).questions[0].answer,'reply')
 await share(teacher.access,'resources',{op:'link',url:'javascript:alert(0)',text:'unsafe'},{},400)
 await share(participant.access,'ending',{message:'x'},{},403)
 await share(teacher.access,'ending',{message:'خدانگهدار',url:'https://example.com'})
 assert.equal((await share(participant.access,'ending-read')).message,'خدانگهدار')
 await share(teacher.access,'ending',{cancel:true})
 const resource=await share(teacher.access,'start',{name:'test.txt',size:4,download:true})
 const resourceHeaders={'x-meet-file':resource.key,'x-meet-offset':'0'}
 await share(teacher.access,'chunk','file',resourceHeaders)
 await share(teacher.access,'finish',{},resourceHeaders)
 assert.equal(await share(participant.access,'download',resource),'file')
 await share(participant.access,'file-remove',resource,{},403)
 await share(teacher.access,'file-remove',resource)
 const lock={key:'like',locked:true}
 await share(participant.access,'reaction-lock',lock,{},403)
 await share(participant.access,'reaction',{key:'hug'},{},400)
 await share(participant.access,'reaction',{key:'like'})
 assert.equal((await share(teacher.access,'rights')).members[self].reaction,'like')
 const lockedReaction=await share(teacher.access,'reaction-lock',lock)
 assert.equal(lockedReaction.members[self].reaction,'')
 await share(participant.access,'reaction',{key:'like'},{},403)
 await share(teacher.access,'reaction',{key:'like'},{},403)
 await share(teacher.access,'reaction-lock',{...lock,locked:false})
 await share(participant.access,'reaction',{key:'like'})
 await share(participant.access,'reaction',{key:''})
 const layout={mode:0,boxes:[[0,0,50,60],...Array(8).fill(null)],order:Array(9).fill(4)}
 await share(participant.access,'layout',layout,{},403)
 await share(teacher.access,'layout',{...layout,boxes:[[0,0,101,100]]},{},400)
 await share(teacher.access,'layout',layout)
 assert.deepEqual((await share(participant.access,'rights')).layout.boxes,layout.boxes)
 const request=await share(participant.access,'screen-request')
 assert.equal(request.members[self].screenRequested,true)
 assert.equal(request.members[self].rights.desktop,false)
 assert.equal((await share(teacher.access,'rights')).members[self].screenRequested,true)
 assert.equal((await share(teacher.access,'rights')).members[self].requestName,'مهدی')
 for(const enabled of [false,true,false]){
  const result=await share(teacher.access,'rights-set',{...change,permission:'desktop',enabled})
  assert.equal(result.members[self].screenRequested,false)
  assert.equal(result.members[self].rights.desktop,enabled)
 }
 await share(participant.access,'rights-set',change,{},403)
 await share(participant.access,'board-request',{},{},403)
 const viewport={room:'whiteboard',x:-10,y:120,w:800,h:500,locked:true}
 await share(participant.access,'board-view',viewport,{},403)
 await share(teacher.access,'board-view',{...viewport,w:0},{},400)
 await share(teacher.access,'board-view',viewport)
 assert.deepEqual(await share(participant.access,'board-view',{room:viewport.room}),viewport)
 assert.equal(await share(participant.access,'board-view',{room:'other'}),null)
 await share(teacher.access,'board-view',{...viewport,locked:false})
 assert.equal((await share(participant.access,'board-view',{room:viewport.room})).locked,false)
 await share(teacher.access,'rights-set',change)
 await share(participant.access,'start',{name:'a.pdf',size:1})
 await share(teacher.access,'rights-set',{...change,enabled:false})
 await share(participant.access,'start',{name:'a.pdf',size:1},{},403)
 const promoted=await share(teacher.access,'rights-set',{...change,permission:'presenter'})
 assert.deepEqual(Object.values(promoted.members[self].rights),Array(5).fill(true))
 await share(participant.access,'board-request')
 await share(teacher.access,'rights-set',{...change,permission:'presenter',enabled:false})
 const prompt={question:'رنگ؟',options:['آبی','قرمز'],kind:'single'}
 await share(participant.access,'poll-start',prompt,{},403)
 for(const kind of ['single','multi','text']){
  const poll=await share(teacher.access,'poll-start',{...prompt,kind})
  const key=poll.key
  await share(participant.access,'poll-close',{key},{},403)
  if(kind==='single')await share(participant.access,'poll-vote',{key,answer:[0,1]},{},400)
  const answer=kind==='text'?'پاسخ من':kind==='single'?[1]:[0,1]
  for(let i=0;i<2;i++){
   const reply=await share(participant.access,'poll-vote',{key,answer})
   assert.equal(reply.count,1)
   assert.deepEqual(reply.answer,answer)
   assert.equal(reply.responses,undefined)
   assert.equal(reply.totals,undefined)
  }
  const results=await share(teacher.access,'poll-close',{key})
  if(kind==='text')assert.deepEqual(results.responses,[answer])
  else assert.deepEqual(results.totals,kind==='single'?[0,1]:[1,1])
  const closed=await share(participant.access,'poll-read')
  assert.equal(closed.closed,true)
  assert.equal(closed.responses,undefined)
  await share(participant.access,'poll-vote',{key,answer},{},409)
 }
 await share(participant.access,'start',{name:'x.png',size:4},{},403)
 await share(teacher.access,'start',{name:'x.html',size:4},{},415)
 const {key}=await share(teacher.access,'start',{name:'test.mp4',size:4})
 const headers={'x-meet-file':key,'x-meet-offset':'0'}
 await share(teacher.access,'chunk','test',headers)
 await share(teacher.access,'finish',{},headers)
 assert.equal((await share(participant.access,'status')).mine,false)
 assert.equal(await share(participant.access,'view',{key}),'test')
 await share(participant.access,'stop',{key},{},403)
 await share(teacher.access,'control',{key,time:20,playing:false})
 assert.equal((await share(participant.access,'status')).time,20)
 await share(teacher.access,'control',{key,view:2,pan:.6,scroll:.35,time:21,playing:false,rate:1.5,free:true})
 const mediaState=await share(participant.access,'status')
 assert.deepEqual([mediaState.view,mediaState.pan,mediaState.scroll,mediaState.time,mediaState.rate,mediaState.free],[2,.6,.35,21,1.5,true])
 await share(participant.access,'control',{key,view:4,time:3,playing:true},{},403)
 await share(teacher.access,'control',{key,free:false})
 assert.equal((await share(participant.access,'status')).free,false)
 await share(teacher.access,'stop',{key})
 const viewer=await post('join',{id:sample.id,guest:true,name:'viewer'})
 await share(teacher.access,'rights-set',change)
 const pdf=await share(participant.access,'start',{name:'sample.pdf',size:4})
 const h={'x-meet-file':pdf.key,'x-meet-offset':'0'}
 await share(participant.access,'chunk','test',h)
 await share(participant.access,'finish',{},h)
 for(const n of [1,2])writeFileSync(join(dir,pdf.key,'page-'+n+'.jpg'),String(n))
 writeFileSync(join(dir,pdf.key,'done'),'2')
 await share(participant.access,'finish',{},h)
 await share(viewer.access,'view',{...pdf,page:2},{},403)
 await share(teacher.access,'control',{...pdf,page:2})
 await share(participant.access,'control',{...pdf,scroll:0.6,mark:{x:0.5,y:0.5,text:'note'}})
 const status=await share(viewer.access,'status')
 assert.equal(status.page,2);assert.equal(status.scroll,0.6);assert.equal(status.marks[0].text,'note')
 const mark={x:.1,y:.3,text:'',shape:'line',points:[.6,.7]}
 await share(viewer.access,'control',{...pdf,mark},{},403)
 await share(teacher.access,'control',{...pdf,mark:{...mark,points:[2,1]}},{},400)
 await share(teacher.access,'control',{...pdf,mark,view:1.25})
 const annotated=await share(viewer.access,'status')
 assert.deepEqual(annotated.marks[1],mark)
 assert.equal(annotated.view,1.25)
 await share(participant.access,'control',{...pdf,undo:true})
 assert.equal((await share(viewer.access,'status')).marks.length,1)
 await share(teacher.access,'control',{...pdf,free:true})
 assert.equal(await share(viewer.access,'view',{...pdf,page:1}),'1')
 await share(viewer.access,'control',{...pdf,page:1},{},403)
 assert.equal((await share(viewer.access,'status')).page,2)
 await share(participant.access,'control',{...pdf,free:false})
 await share(viewer.access,'view',{...pdf,page:1},{},403)
 await share(teacher.access,'stop',pdf)
 assert.equal(await share(participant.access,'status'),null)
 assert.equal(JSON.parse(Buffer.from(participant.video.jwt.split('.')[1],'base64url')).context.user.name,'مهدی')
 assert.equal((await post('join',{id:sample.id,name:' teacher ',password})).role,'host')
 await post('join',{id:sample.id,guest:false,name:'teacher',password:'wrong'},403)
 await post('info',{id:room.id},404);await post('list',{},401)
 await post('login',{password})
 const rootCookie=cookie,account={customers:true,username:'academy',password,roomLimit:1,seatLimit:5}
 await post('save',account)
 await post('save',account,409)
 cookie=''
 await post('login',{username:'academy',password})
 const clientCookie=cookie
 assert.equal((await post('list',{profile:true})).admin,false)
 assert.deepEqual(await post('list'),[])
 await post('list',{customers:true},403)
 await post('save',{...account,username:'extra'},403)
 await post('join',{manager:true,id:sample.id},403)
 await post('list',{history:true,id:sample.id},403)
 await post('save',{remove:true,id:sample.id,version:sample.version},403)
 const course={name:'Math',users:[{role:'host',name:'teacher',password}],config:{},guest:true,guestPassword:'example-guest',capacity:4}
 await post('save',{...course,capacity:6},413)
 const created=await post('save',course)
 await post('save',course,413)
 const visitor={id:created.id,name:'Ali',guest:true}
 await post('join',visitor,403)
 const access=await post('join',{...visitor,guestPass:course.guestPassword})
 assert.equal(JSON.parse(Buffer.from(access.video.jwt.split('.')[1],'base64url')).context.user.capacity,4)
 assert.equal((await post('join',{id:created.id,name:'teacher',password})).role,'host')
 const personal=await post('list',{preferences:true})
 await post('save',{preferences:true,version:personal.version,config:{disableChat:false},guest:true})
 cookie=rootCookie
 assert.deepEqual(await post('list',{preferences:true}),changed)
 assert.equal((await post('list',{customers:true}))[0].used,1)
 await post('save',{...account,edit:true,seatLimit:2},413)
 await post('save',{...account,edit:true,password:'test-new-password'})
 cookie=clientCookie
 await post('list',{},401)
 console.log('PASS')
}finally{if(child.exitCode===null)await stop();unlinkSync(DB);rmdirSync(dir)}

