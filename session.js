const {Authflow,Titles}=require('prismarine-auth')
const {temporary}=require('./core')

function retryable(error){
 const msg=String(error.message||error)
 if(/invalid_grant|interaction_required|invalid_client|^40[134]\b/i.test(msg))return false
 return temporary(error)||/^(408|5\d\d)\b|UND_ERR_|EAI_|EHOST|ECONN|EPIPE|ENET|ENOTFOUND|ETIMEDOUT|aborted|temporary failure/i.test(msg+' '+error.cause)
}
function flowFor(account,cache,code){
 const flow=new Authflow(account,cache,{authTitle:Titles.MinecraftNintendoSwitch,deviceType:'Nintendo',flow:'live'},code)
 if(!code){
  // Keep network failures distinct from explicit requests for user interaction.
  flow.getMsaToken=async()=>{
   const m=flow.msa
   const at=await m.getAccessToken()
   if(at?.valid&&!m.forceRefresh)return at.token
   if(!(await m.getRefreshToken())?.token)throw new URIError('interaction_required')
   const fresh=await m.refreshTokens()
   if(!fresh?.access_token)throw new URIError('interaction_required')
   return fresh.access_token
  }
 }
 return flow
}
async function obtain(flow,options,renew,log){
 for(let attempt=0;attempt<2;attempt++){
  flow.mca.forceRefresh=renew
  if(renew)log('Renewing Minecraft Java session')
  try{
   // The library otherwise swallows profile errors, including DNS and HTTP failures.
   const result=await flow.getMinecraftJavaToken({...options,fetchProfile:false,fetchCertificates:false})
   result.profile=await flow.mca.fetchProfile(result.token)
   if(!result.profile?.name||!result.profile.id)throw Error('Missing Java profile')
   if(options.fetchCertificates)result.certificates=await flow.mca.fetchCertificates(result.token).catch(()=>undefined)
   return result
  }catch(e){
   if(!renew&&!attempt&&/^401\b/.test(String(e.message))){renew=true;continue}
   throw e
  }
 }
}
function clientType(Base,account,cache,renew,log){
 return class extends Base{
  constructor(...args){
   super(...args)
   const flow=flowFor(account,cache)
   this.authflow={getMinecraftJavaToken:options=>obtain(flow,options,renew,log)}
  }
 }
}
module.exports={flowFor,obtain,clientType,retryable}
