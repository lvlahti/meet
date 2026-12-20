import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const script=readFileSync('settings.js','utf8')+';\n'+readFileSync('classroom.js','utf8')
const id='ab'.repeat(24)
function open(ticket){
 let out
 const config={prejoinConfig:{hideDisplayName:true}}
 vm.runInNewContext(script,{window:{config},location:{pathname:'/'+id,replace:x=>out=x},history:{replaceState:(a,b,x)=>out=x},sessionStorage:{getItem:key=>{assert.equal(key,'meet.class.'+id);return JSON.stringify(ticket)},removeItem:()=>{}}})
 return {out,config}
}
assert.equal(open(null).out,'/class/'+id)
assert.equal(open({jwt:'test',expires:0}).out,'/class/'+id)
const result=open({jwt:'test',expires:Date.now()+60000,lang:'fa',config:{prejoin:true,startWithVideoMuted:true,'button.camera':false,'tileView.numberOfVisibleTiles':9}})
assert.equal(result.out,'/'+id+'#jwt=test')
assert.equal(result.config.tileView.numberOfVisibleTiles,9)
assert.ok(!result.config.toolbarButtons.includes('camera'))
assert.ok(result.config.toolbarButtons.includes('hangup'))
assert.equal(result.config.defaultLanguage,'fa')
assert.equal(result.config.startWithVideoMuted,true)
assert.equal(result.config.prejoinConfig.hideDisplayName,true)
assert.equal(result.config.prejoinConfig.enabled,true)
assert.ok(!readFileSync('portal.html','utf8').includes('JitsiMeetExternalAPI'))
console.log('Native handoff tests passed')
