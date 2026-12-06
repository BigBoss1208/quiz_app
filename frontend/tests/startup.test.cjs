const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
function load(relative,extra={}){
 const exports={};
 const source=fs.readFileSync(path.join(__dirname,'../src',relative),'utf8')
  .replace(/import\.meta\.env\.VITE_API_URL/g,JSON.stringify('https://quiz-manhnhom-api.onrender.com/api'))
  .replace(/import\.meta\.env\.PROD/g,'true');
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInNewContext(output,{exports,fetch,AbortController,DOMException,TypeError,Response,Date,setTimeout,clearTimeout,atob,...extra});return exports;
}
const {fetchStartupResource,STARTUP_TIMEOUT_MS,STARTUP_BUDGET_MS}=load('services/startupFetch.ts');
const json=()=>new Response('[]',{headers:{'content-type':'application/json'}});
const fast={timeoutMs:50,retryDelayMs:1,attempts:3};

test('startup budget accommodates Render cold start beyond the former 20 seconds',()=>{
 assert.ok(STARTUP_TIMEOUT_MS>20_000);assert.ok(STARTUP_BUDGET_MS>=120_000);
});
test('immediate wake responses keep recovering for 105 seconds within a bounded deadline',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 const client=load('services/startupFetch.ts');let calls=0;
 const pending=client.fetchStartupResource('https://api.test/',{}, {fetcher:async()=>{
  calls++;return Date.now()<105_000?new Response('',{status:503}):json();
 }});
 for(let elapsed=0;elapsed<=105_000;elapsed+=5000){
  for(let i=0;i<10;i++)await Promise.resolve();
  if(elapsed<105_000)t.mock.timers.tick(5000);
 }
 assert.equal((await pending).status,200);assert.ok(calls>3);assert.equal(Date.now(),105_000);
});
test('immediate failures stop at the recovery deadline',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 const client=load('services/startupFetch.ts');let calls=0;
 const result=client.fetchStartupResource('https://api.test/',{}, {fetcher:async()=>{calls++;return new Response('',{status:503});}}).then(()=>null,e=>e.message);
 for(let elapsed=0;elapsed<=STARTUP_BUDGET_MS;elapsed+=5000){
  for(let i=0;i<10;i++)await Promise.resolve();
  if(elapsed<STARTUP_BUDGET_MS)t.mock.timers.tick(5000);
 }
 assert.match(await result,/Máy chủ/);assert.ok(calls<20);assert.equal(Date.now(),STARTUP_BUDGET_MS);
});
test('temporary HTTP errors, network errors and HTML wake page recover to JSON',async()=>{
 for(const first of [()=>new Response('',{status:503}),()=>new Response('Waking up',{headers:{'content-type':'text/html'}}),()=>{throw new TypeError('network failed');}]){
  let calls=0;const response=await fetchStartupResource('https://api.test/',{}, {...fast,fetcher:async()=>{calls++;return calls===1?first():json();}});
  assert.equal(response.status,200);assert.equal(calls,2);
 }
});
test('per-attempt timeout aborts request and retries with a fresh signal',async()=>{
 let calls=0;const signals=[];
 const response=await fetchStartupResource('https://api.test/',{}, {...fast,timeoutMs:5,fetcher:async(_url,init)=>{
  calls++;signals.push(init.signal);if(calls===2)return json();
  return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('timeout','AbortError'))));
 }});
 assert.equal(response.status,200);assert.equal(calls,2);assert.equal(signals[0].aborted,true);assert.notEqual(signals[0],signals[1]);
});
test('caller cancellation stops recovery and does not replay an aborted request',async()=>{
 const controller=new AbortController();let calls=0;
 const pending=fetchStartupResource('https://api.test/',{signal:controller.signal},{...fast,fetcher:async(_url,init)=>{
  calls++;controller.abort();throw new DOMException('canceled','AbortError');
 }});
 await assert.rejects(pending,{name:'AbortError'});assert.equal(calls,1);
});
test('ordinary client errors are returned once and startup failures are bounded',async()=>{
 for(const status of [400,401,403,404]){let calls=0;const result=await fetchStartupResource('https://api.test/',{},{...fast,fetcher:async()=>{calls++;return new Response('',{status});}});assert.equal(calls,1);assert.equal(result.status,status);}
 let calls=0;await assert.rejects(()=>fetchStartupResource('https://api.test/',{},{...fast,fetcher:async()=>{calls++;return new Response('',{status:503});}}),/Máy chủ/);assert.equal(calls,3);
});
test('writes are never retried automatically even on network failure',async()=>{
 for(const method of ['POST','PUT','DELETE','PATCH']){
  let calls=0;await assert.rejects(()=>fetchStartupResource('https://api.test/',{method,body:'{}'},{...fast,fetcher:async()=>{calls++;throw new TypeError('network failed');}}));assert.equal(calls,1);
 }
});
test('public discovery ignores old JWTs and omits content-type preflight header',async()=>{
 const requests=[];
 const payload=Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');
 const storage={getItem:()=>JSON.stringify({id:7,token:`header.${payload}.old-signature`,vaiTro:'USER'})};
 const api=load('services/api.ts',{localStorage:storage,window:{dispatchEvent:()=>{throw new Error('Public reads must not log out the user');}},require:()=>({fetchStartupResource:async(url,init)=>{requests.push({url,init});return json();}})});
 assert.equal(api.layAuth().id,7);
 await api.layDanhSachChuDeThongKe();await api.layNhomMon();
 assert.equal(requests.length,2);
 for(const {url,init} of requests){assert.ok(url.startsWith('https://quiz-manhnhom-api.onrender.com/api/'));assert.equal(init.headers.Accept,'application/json');assert.equal(init.headers.Authorization,undefined);assert.equal(init.headers['Content-Type'],undefined);}
});
