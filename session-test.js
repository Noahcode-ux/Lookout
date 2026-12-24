const assert=require('node:assert/strict')
const {obtain,retryable,flowFor}=require('./session')
async function test(){
 let calls=[]
 const flow={
  async getMinecraftJavaToken(){calls.push(this.mca.forceRefresh);return {}},
  mca:{async fetchProfile(){
   if(!this.forceRefresh)throw Error('401 Unauthorized')
   return {name:'LocalTest',id:'test'}
  }}
 }
 await obtain(flow,{},false,()=>{})
 assert.deepEqual(calls,[false,true])
 calls=[]
 flow.mca.fetchProfile=async()=>{throw Error('401 Unauthorized')}
 await assert.rejects(obtain(flow,{},false,()=>{}),/401/)
 assert.deepEqual(calls,[false,true])
 for(const e of ['503 Service Unavailable','502 Bad Gateway','fetch failed','429 Too Many Requests','408 Request Timeout'])assert(retryable(Error(e)))
 for(const e of ['401 Unauthorized','403 Forbidden','invalid_grant','interaction_required','404 Not Found'])assert(!retryable(Error(e)))
 const fs=require('fs'),dir=fs.mkdtempSync(require('os').tmpdir()+'/mcafk-renew-')
 try{
  const f=flowFor('test',dir)
  await assert.rejects(f.getMsaToken(),/interaction_required/)
  f.msa.getAccessToken=async()=>({valid:false})
  f.msa.getRefreshToken=async()=>({token:true})
  f.msa.refreshTokens=async()=>{throw Error('fetch failed')}
  await assert.rejects(f.getMsaToken(),retryable)
  f.msa.refreshTokens=async()=>({access_token:'mock'})
  assert.equal(await f.getMsaToken(),'mock')
 }finally{fs.rmSync(dir,{recursive:true})}
 console.log('PASS cached session, bounded 401 renewal, temporary outages, interaction required, refresh')
}
test().catch(()=>{console.error('Session tests failed');process.exitCode=1})
