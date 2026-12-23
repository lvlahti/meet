import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const script=readFileSync('settings.js','utf8')+';\n'+readFileSync('classroom.js','utf8')
const id='ab'.repeat(24)
function open(ticket,path=id){
 let out
 const config={prejoinConfig:{hideDisplayName:true}}
 vm.runInNewContext(script,{window:{config},location:{pathname:'/'+path,replace:x=>out=x},history:{replaceState:(a,b,x)=>out=x},sessionStorage:{getItem:key=>{assert.equal(key,'meet.class.'+id);return JSON.stringify(ticket)},removeItem:()=>{}}})
 return {out,config}
}
assert.equal(open(null).out,'/class/'+id)
assert.equal(open({jwt:'test',expires:0}).out,'/class/'+id)
const result=open({jwt:'test',expires:Date.now()+60000,lang:'fa',config:{prejoin:true,startWithVideoMuted:true,'button.camera':false,'tileView.numberOfVisibleTiles':9}})
assert.equal(open(null,'mmd').out,'/class/mmd')
assert.equal(open(null,'MMD/').out,'/class/mmd')
assert.equal(JSON.parse(decodeURIComponent(result.out.split('#jwt=')[1])),'test')
assert.equal(result.config.tileView.numberOfVisibleTiles,9)
assert.ok(!result.config.toolbarButtons.includes('camera'))
assert.ok(result.config.toolbarButtons.includes('hangup'))
assert.equal(result.config.defaultLanguage,'fa')
assert.equal(result.config.startWithVideoMuted,true)
assert.equal(result.config.prejoinConfig.hideDisplayName,true)
assert.equal(result.config.prejoinConfig.enabled,true)
assert.equal(open({jwt:'test',expires:Date.now()+60000,config:{prejoin:false}}).config.prejoinConfig.enabled,false)
assert.ok(!readFileSync('portal.html','utf8').includes('JitsiMeetExternalAPI'))
console.log('Native handoff tests passed')
import './settings.js'
const seen=new Set()
for (const group of MeetSettings.groups) {
 assert.ok(MeetSettings.sections[group.section])
 for (const {key,type} of group.items) {
  assert.ok(!seen.has(key),key)
  seen.add(key)
  const value=type==='bool'?true:type.includes(':')?Number(type.split(':')[0]):key==='resolution'?180:type.split(',')[0]
  const cfg=open({jwt:'mock',expires:Date.now()+60000,config:{[key]:value}}).config
  const [base,child]=(key==='prejoin'?'prejoinConfig.enabled':key).split('.')
  if(base==='rights')assert.equal(cfg.rights,undefined)
  else if(base==='button')assert.ok(cfg.toolbarButtons.includes(child),key)
  else assert.equal(child?cfg[base][child]:cfg[base],value,key)
 }
}
console.log(seen.size,'unique preferences mapped')

const portalSource=readFileSync('portal.html','utf8')
const joinSource=portalSource.slice(portalSource.indexOf('async function join(){'),portalSource.indexOf(' let guest=r.guest'))
const demoPath='/class/academy/test'
let redirect=''
const cached={path:demoPath,version:'current',jwt:'test',expires:Date.now()+60000}
const runReload=()=>vm.runInNewContext(joinSource+'} join()',{api:async()=>({id,active:true,path:demoPath,version:'current'}),id:'academy/test',performance:{getEntriesByType:()=>[{type:'reload'}]},location:{replace:x=>redirect=x},sessionStorage:{getItem:()=>JSON.stringify(cached)}})
await runReload()
assert.equal(redirect,'/'+id)
redirect='';cached.version='expired';await runReload()
assert.equal(redirect,'')
console.log('Public URL reload checks passed')
