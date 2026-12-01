// Generated with the support of codex
// Dependency-free smoke test using installed Chrome and its DevTools protocol.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, extname, join } from 'node:path';
import assert from 'node:assert/strict';

const root=resolve(import.meta.dirname,'../..');
// Serve actual modules and the JSON export over HTTP, just as the page expects.
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    const file=resolve(root,`.${decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname)}`);
    if(!file.startsWith(root+ '\\')) {res.writeHead(403);res.end();return;}
    const body=await readFile(file);
    const mime={'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.csv':'text/csv'};
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(body);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
const profile=await mkdtemp(join(tmpdir(),'uc-csu-chrome-'));
// An isolated temporary profile keeps the test separate from the user's browser.
const chrome=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'
],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let ws;
try {
  const endpoint=await new Promise((resolve,reject)=>{
    let output='';
    const timeout=setTimeout(()=>reject(Error('Chrome startup timed out')),20000);
    chrome.on('error',reject);
    chrome.stderr.on('data',chunk=>{
      output+=chunk;
      const match=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if(match){clearTimeout(timeout);resolve(match[1]);}
    });
  });
  ws=new WebSocket(endpoint);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let id=0; const pending=new Map(), errors=[];
  ws.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.id){const p=pending.get(message.id);pending.delete(message.id);message.error?p.reject(Error(message.error.message)):p.resolve(message.result);}
    if(message.method==='Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text+': '+JSON.stringify(message.params.exceptionDetails.exception));
  };
  // Match asynchronous DevTools responses to requests, with a bounded timeout.
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const current=++id;
    const timeout=setTimeout(()=>{pending.delete(current);reject(Error(`DevTools timed out: ${method}`));},30000);
    pending.set(current,{resolve:value=>{clearTimeout(timeout);resolve(value);},reject:error=>{clearTimeout(timeout);reject(error);}});
    ws.send(JSON.stringify({id:current,method,params,...(sessionId?{sessionId}:{})}));
  });
  // Attach to one page target so commands affect the test tab rather than the browser.
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const cdp=(method,params)=>send(method,params,sessionId);
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/lecturer/comparisons.html`});
  const evaluate=async expression=>{
    const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitFor=async expression=>{
    const deadline=Date.now()+25000;
    while(Date.now()<deadline){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,150));}
    throw Error(`Timed out: ${expression}. Page status: ${await evaluate("document.querySelector('#load-status').textContent")}`);
  };
  await waitFor("document.querySelector('#load-status').hidden");
  assert.equal(await evaluate("document.querySelectorAll('.comparison').length"),2);
  assert.ok(await evaluate("document.querySelectorAll('#uc .chart-row').length >= 9"));
  assert.equal(await evaluate("document.querySelectorAll('#csu .chart-row').length"),22);
  assert.equal(await evaluate("[...document.querySelectorAll('#uc .chart-row')].some(e=>e.__data__.key==='san francisco')"),false);
  // Change values through their normal DOM events to exercise the page controller.
  const set=async(selector,value)=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await set('#csu .scenario-mode','campus');
  await set('#csu .edit-campus','bakersfield');
  await evaluate("(()=>{const share=document.querySelector('#csu .share');share.value=10;share.dispatchEvent(new Event('input',{bubbles:true}));const pay=document.querySelector('#csu .pay');pay.value=65000;pay.dispatchEvent(new Event('input',{bubbles:true}));})()");
  await set('#csu .scenario-mode','uniform');
  await evaluate("document.querySelector('#csu .headcount-button').click()");
  assert.equal(await evaluate("document.querySelector('#csu .scenario-mode').value"),'campus');
  assert.ok(Math.abs(await evaluate("+document.querySelector('#csu .share').value")-100*367/598)<0.0001);
  assert.equal(await evaluate("document.querySelector('#csu .share').disabled"),false);
  assert.equal(await evaluate("+document.querySelector('#csu .pay').value"),65000);
  await set('#csu .sort','lecturer-share');
  assert.ok(await evaluate("(()=>{const shares=[...document.querySelectorAll('#csu .chart-row')].map(e=>e.__data__).map(r=>r.lecturerCount/r.count);return shares.every((s,i)=>!i||shares[i-1]>=s)})()"));
  await set('#csu .scenario-mode','uniform');
  await set('#csu .sort','gap');
  await set('#uc .group','department');
  assert.equal(await evaluate("[...document.querySelectorAll('#uc .filter option')].some(e=>e.value==='san francisco')"),false);
  assert.ok(await evaluate("document.querySelectorAll('#uc .chart-row').length >= 9"));
  await set('#uc .filter','berkeley');
  await set('#uc .horizon','1');
  await set('#uc .year','2013');
  assert.ok(await evaluate("document.querySelector('#uc .status').textContent.includes('2013')"));
  await evaluate("document.querySelector('#uc .chart-row').focus();document.querySelector('#uc .chart-row').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
  assert.ok(await evaluate("document.querySelector('#uc .row-detail').textContent.includes('Faculty mean')"));
  const before=await evaluate("document.querySelector('#csu .chart-row').getAttribute('aria-label')");
  await evaluate("(()=>{let e=document.querySelector('#csu .pay');e.value=100000;e.dispatchEvent(new Event('input',{bubbles:true}));})()");
  assert.notEqual(await evaluate("document.querySelector('#csu .chart-row').getAttribute('aria-label')"),before);
  await evaluate("(()=>{let e=document.querySelector('#csu .share');e.value=100;e.dispatchEvent(new Event('input',{bubbles:true}));})()");
  assert.equal(await evaluate("document.querySelector('#csu .share').getAttribute('aria-invalid')"),'true');
  await evaluate("document.querySelector('#csu .reset-button').click()");
  await set('#csu .scenario-mode','campus');
  assert.equal(await evaluate("document.querySelector('#csu .campus-picker').hidden"),false);
  await set('#csu .edit-campus','san diego');
  await set('#csu .group','department');
  await set('#csu .filter','san diego');
  await set('#csu .horizon','5');
  assert.ok(await evaluate("document.querySelectorAll('#csu .chart-row').length > 0"));
  // Capture the default comparison rather than the test's intermediate filters.
  await set('#uc .group','university'); await set('#uc .year','2024');await set('#uc .horizon','1');
  await set('#csu .group','university');await set('#csu .horizon','1');await set('#csu .scenario-mode','uniform');
  await evaluate("document.querySelector('#csu .reset-button').click();document.querySelector('#uc').scrollIntoView()");
  await new Promise(r=>setTimeout(r,700));
  await mkdir(join(root,'.cache'),{recursive:true});
  const desktop=await cdp('Page.captureScreenshot',{format:'png'});
  await writeFile(join(root,'.cache/desktop.png'),Buffer.from(desktop.data,'base64'));
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await new Promise(r=>setTimeout(r,500));
  assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Page overflows mobile viewport');
  await evaluate("document.querySelector('#uc').scrollIntoView()");
  await new Promise(r=>setTimeout(r,500));
  const mobile=await cdp('Page.captureScreenshot',{format:'png'});
  await writeFile(join(root,'.cache/mobile.png'),Buffer.from(mobile.data,'base64'));
  assert.deepEqual(errors,[]);
  console.log('Browser smoke passed: both charts, grouping/filtering, years/horizons, keyboard selection, CSU inputs/reset/campus mode, mobile overflow, no runtime exceptions. Screenshots in .cache/.');
}finally{
  if(ws) ws.close();
  chrome.kill(); server.close();
}
