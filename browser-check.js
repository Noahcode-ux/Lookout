const http=require('http'),url=require('fs').readFileSync('private/map-url','utf8').trim()
function test(path,headers){
 return new Promise(resolve=>http.get(new URL(path,url),{headers},r=>{r.resume();resolve(r.statusCode)}).on('error',()=>resolve(0)))
}
;(async()=>{
 const nav={'Sec-Fetch-Site':'cross-site','Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document'}
 const codes=await Promise.all([test('.',nav),test('live?v=',{'Sec-Fetch-Site':'same-origin'}),test('live?v=',nav),test('.',{'Host':'example.org'}),test('/',{})])
 console.log('Navigation, same-origin data, cross-site data, foreign host, missing key:',codes)
 if(codes.join()!= '200,200,403,403,404')process.exitCode=1
})()
