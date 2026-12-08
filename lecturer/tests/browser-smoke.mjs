// Generated with the support of codex
// Dependency-free smoke test using installed Chrome and its DevTools protocol.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, extname, join, sep } from 'node:path';
import assert from 'node:assert/strict';
import { buildStoryData, campusExtremes } from '../js/story-data.mjs';

const root=resolve(import.meta.dirname,'../..');
const expectedStory=buildStoryData(JSON.parse(await readFile(join(root,'lecturer/data/chart-data.json'),'utf8')));
// Serve actual modules and the JSON export over HTTP, just as the page expects.
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    const file=resolve(root,`.${decodeURIComponent(url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname)}`);
    if(!file.startsWith(root + sep)) {res.writeHead(403);res.end();return;}
    const body=await readFile(file);
    const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.csv':'text/csv'};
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
    const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}).catch(error=>{throw Error(`${error.message}: ${expression}`);});
    if(result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitFor=async expression=>{
    const deadline=Date.now()+25000;
    while(Date.now()<deadline){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,150));}
    throw Error(`Timed out: ${expression}. Page status: ${await evaluate("document.querySelector('#lecturer-load-status, #load-status')?.textContent")}`);
  };
  await waitFor("document.querySelector('#load-status').hidden");
  assert.equal(await evaluate("document.querySelectorAll('.comparison').length"),2);
  assert.ok(await evaluate("document.querySelectorAll('#uc .chart-row').length >= 9"));
  assert.equal(await evaluate("document.querySelectorAll('#csu .chart-row').length"),22);
  assert.equal(await evaluate("[...document.querySelectorAll('#uc .chart-row')].some(e=>e.__data__.key==='san francisco')"),false);
  assert.ok(await evaluate("document.querySelector('.site-nav a[aria-current=page]').textContent.includes('Lecturer Interactive')"));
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
  assert.ok(await evaluate("[...document.querySelectorAll('.chart-wrap')].every(box=>box.scrollWidth<=box.clientWidth+1)"),'Interactive charts must fit without horizontal scrollbars');
  await evaluate("document.querySelector('#uc').scrollIntoView()");
  await new Promise(r=>setTimeout(r,500));
  const mobile=await cdp('Page.captureScreenshot',{format:'png'});
  await writeFile(join(root,'.cache/mobile.png'),Buffer.from(mobile.data,'base64'));

  // Exercise the homepage through actual scroll events in both directions.
  await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/`});
  await waitFor("document.querySelector('#lecturer-load-status')?.hidden && document.querySelector('#lecturer-story .story-row')");
  assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .step').length"),7);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#lecturer-story .step')].map(step=>+step.dataset.scene)"),[-1,4,5,0,1,2,3]);
  assert.ok(await evaluate("document.querySelector('.site-nav a[href=\"lecturer/comparisons.html\"]').textContent.includes('Lecturer Interactive')"));
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#lecturer-story .card p')].map(node=>node.textContent)"),[
    'Lecturer percentage is also part of the pay gap story.',
    'The CSU has a higher lecturer percentage than the UC and also has a smaller pay gap between faculty and students at both one and five years.',
    'Further, this trend persists at the campus level, with lower lecturer campuses having larger pay gaps.',
    'Looking into the UCs, the higher the percentage of lecturers on a campus, the smaller the gap is between faculty and graduate pay. Zooming in, some campus departments rely more heavily on lecturers.',
    'At UC Berkeley, the departments where students out-earn faculty (Computer Science & Public Administration) also have the highest percentages of lecturers (61% lecturers & 77% lecturers).',
    'Some universities rely much more heavily on lecturers (Berkeley 49% vs. UCSB 26.7%), and this is also directly related to gaps.',
    'Explore these differences further here.',
  ]);
  assert.equal(await evaluate("document.querySelector('.lecturer-story .controls')"),null);
  await evaluate("window.lecturerRows = new Map([...document.querySelectorAll('#lecturer-story .motion-row')].map(node => [node.dataset.rowId, node]))");
  const scrollScene=async index=>{
    await evaluate(`(()=>{const step=document.querySelector('#lecturer-story .step[data-scene="${index}"]');window.scrollTo(0,step.getBoundingClientRect().top+scrollY-innerHeight*0.35);})()`);
    await waitFor(`document.querySelector('#lecturer-story .step.is-active')?.dataset.scene === '${index}'`);
    await new Promise(r=>setTimeout(r,1450));
  };
  const disclaimerText='Disclaimer: due to difficulties in sourcing complete lecturer data from the CSU, the following aggregates are estimated using the 2025 CSU Faculty Headcount and the 2023 CSU Faculty Compensation Study.';
  await scrollScene(-1);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].map(row=>row.dataset.rowId)"),['system:uc','system:csu']);
  assert.equal(await evaluate("document.querySelector('#lecturer-estimate-disclaimer').textContent"),disclaimerText);
  await evaluate("document.querySelector('#lecturer-estimate-note button').dispatchEvent(new PointerEvent('pointerenter'))");
  assert.equal(await evaluate("document.querySelector('#lecturer-estimate-disclaimer').hidden"),false);
  const disclaimerImage=await cdp('Page.captureScreenshot',{format:'png'});
  await writeFile(join(root,'.cache/lecturer-disclaimer.png'),Buffer.from(disclaimerImage.data,'base64'));
  await evaluate("document.querySelector('#lecturer-estimate-note button').dispatchEvent(new PointerEvent('pointerleave'))");
  await new Promise(r=>setTimeout(r,200));
  assert.equal(await evaluate("document.querySelector('#lecturer-estimate-disclaimer').hidden"),true);
  await evaluate("document.querySelector('#lecturer-estimate-note button').focus()");
  assert.equal(await evaluate("document.querySelector('#lecturer-estimate-disclaimer').hidden"),false);
  await evaluate("document.querySelector('#lecturer-estimate-note button').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  assert.equal(await evaluate("document.querySelector('#lecturer-estimate-disclaimer').hidden"),true);
  const checkSharesFit=async()=>{
    assert.ok(await evaluate(`(()=>{
      const box=document.querySelector('#lecturer-story-chart'),svg=box.querySelector('svg');
      const bounds=svg.getBoundingClientRect();
      if(box.scrollHeight>box.clientHeight+1 || box.scrollWidth>box.clientWidth+1)return false;
      const ticks=[...svg.querySelectorAll('.share-axis .tick')];
      const zero=ticks.find(tick=>tick.__data__===0).transform.baseVal.consolidate().matrix.f;
      const hundred=ticks.find(tick=>tick.__data__===100).transform.baseVal.consolidate().matrix.f;
      for(const row of box.querySelectorAll('.story-row')) {
        const bar=row.querySelector('.one-bar');
        if(Math.abs(+bar.getAttribute('height')-(zero-hundred)*row.__data__.share/100)>.1)return false;
        if(getComputedStyle(bar).fill!==(row.dataset.system==='uc'?'rgb(235, 104, 52)':'rgb(98, 80, 214)'))return false;
      }
      return [...box.querySelectorAll('.story-row .story-label')].every(node=>{
        const label=node.getBoundingClientRect();
        return label.left>=bounds.left-1 && label.right<=bounds.right+1 && label.bottom<=bounds.bottom+1;
      });
    })()`),'All campus percentages and names must fit without chart scrolling');
  };
  for(const index of [-1,4,5,0,1,2,3,2,1,0,5,4,-1,0]) {
    await scrollScene(index);
    assert.ok(await evaluate("[...document.querySelectorAll('#lecturer-story .motion-row')].every(node => window.lecturerRows.get(node.dataset.rowId) === node)"),'Scene replaced existing bars');
    assert.equal(await evaluate("document.querySelectorAll('#lecturer-story svg.lecturer-motion').length"),1);
    assert.ok(await evaluate("(()=>{const box=document.querySelector('#lecturer-story-chart');return box.scrollHeight<=box.clientHeight+1 && box.scrollWidth<=box.clientWidth+1})()"),'Story panels must fit without inner scrollbars');
    assert.equal(await evaluate("document.querySelector('#lecturer-estimate-note').hidden"),![ -1,4,5 ].includes(index));
    if(index===-1) {
      assert.ok(await evaluate(`(()=>{
        for(const row of document.querySelectorAll('#lecturer-story .story-row')) {
          const faculty=row.querySelector('.faculty-dot');
          if(+faculty.getAttribute('r')!==4.5)return false;
          for(const kind of ['one','five']) {
            const dot=row.querySelector('.'+kind+'-bar');
            if(+dot.getAttribute('width')!==9 || +dot.getAttribute('rx')!==4.5 || +dot.getAttribute('y')!==-4.5)return false;
          }
          if([...row.querySelectorAll('.gap-value')].some(label=>+label.getAttribute('opacity')!==0))return false;
        }
        return true;
      })()`),'Opening must show three aligned pay dots without gap labels');
      const dotsScreenshot=await cdp('Page.captureScreenshot',{format:'png'});
      await writeFile(join(root,'.cache/lecturer-story-dots.png'),Buffer.from(dotsScreenshot.data,'base64'));
    }
    if(index===0 || index===1 || index===2) {
      assert.ok(await evaluate(`(()=>{
        const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
        for(const row of document.querySelectorAll('#lecturer-story .story-row')) {
          for(const [kind,key] of [['one','gap1'],['five','gap5']]) {
            const value=row.__data__[key],label=row.querySelector('.'+kind+'-gap-value');
            if(value===null) {if(+label.getAttribute('opacity')!==0)return false;continue;}
            if(+label.getAttribute('opacity')!==1)return false;
            if(label.textContent!==(value<0?'-':'+')+money.format(Math.abs(value)))return false;
          }
        }
        return true;
      })()`),'Each gap bar must display its signed dollar value');
    }
    if(index===1) {
      assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .story-highlight').length"),2);
      assert.equal(await evaluate("document.querySelector('#lecturer-scene-title').textContent"),'UC Berkeley');
      assert.equal(await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].some(node=>node.__data__.key==='Other')"),false);
      await evaluate("(()=>{const row=document.querySelector('#lecturer-story .story-row');window.lecturerGapScale=+row.querySelector('.one-bar').getAttribute('width')/Math.abs(row.__data__.gap1)})()");
      assert.ok(await evaluate(`(()=>{
        const zero=+document.querySelector('#lecturer-story .gap-zero').getAttribute('x1');
        const scales=[];
        for(const row of document.querySelectorAll('#lecturer-story .story-row')) {
          for(const [kind,key] of [['one','gap1'],['five','gap5']]) {
            const value=row.__data__[key],bar=row.querySelector('.'+kind+'-bar');
            if(value===null) {if(+bar.getAttribute('opacity')!==0)return false;continue;}
            const x=+bar.getAttribute('x'),width=+bar.getAttribute('width');
            if(Math.abs((value>=0?x:x+width)-zero)>.1)return false;
            if(value)scales.push(width/Math.abs(value));
          }
        }
        return scales.every(scale=>Math.abs(scale-scales[0])<.000001);
      })()`),'Bars must measure signed gaps from zero on the same scale');
    }
    if(index===2) {
      assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .story-row').length"),2);
      assert.ok(await evaluate(`(()=>{
        const row=document.querySelector('#lecturer-story .story-row');
        const scale=+row.querySelector('.one-bar').getAttribute('width')/Math.abs(row.__data__.gap1);
        const plot=document.querySelector('#lecturer-story svg.lecturer-motion');
        const ticks=[...plot.querySelectorAll('.dollar-axis .tick')].map(tick=>tick.__data__);
        return scale>window.lecturerGapScale && plot.viewBox.baseVal.height<350
          && parseFloat(getComputedStyle(row.querySelector('.story-label')).fontSize)>14
          && ticks.includes(0) && ticks.every(value=>value>=0);
      })()`),'Berkeley/UCSB should zoom into a compact plot with larger labels and a zero baseline');
      const closeup=await cdp('Page.captureScreenshot',{format:'png'});
      await writeFile(join(root,'.cache/lecturer-story-comparison.png'),Buffer.from(closeup.data,'base64'));
    }
    if(index===3) {
      assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .share-axis').length"),1);
      assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .story-row').length"),31);
      assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .story-row[data-system=csu]').length"),22);
      assert.equal(await evaluate("document.querySelector('#lecturer-story-legend').style.visibility"),'hidden');
      await checkSharesFit();
      const shares=await cdp('Page.captureScreenshot',{format:'png'});
      await writeFile(join(root,'.cache/lecturer-shares-desktop.png'),Buffer.from(shares.data,'base64'));
    }
    if(index===4 || index===5) {
      assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .story-row').length"),index===4?2:10);
      assert.ok(await evaluate("!document.querySelector('#lecturer-model-source').hidden && [...document.querySelectorAll('#lecturer-model-source a')].some(link=>link.href.endsWith('CSU-BOT-Presentation-FINAL.pdf#page=16'))"));
      const capture=await cdp('Page.captureScreenshot',{format:'png'});
      await writeFile(join(root,`.cache/lecturer-model-${index}.png`),Buffer.from(capture.data,'base64'));
    }
  }
  // Capture a split in progress, then reverse it before the animation settles.
  const departmentId='department:Computer Science';
  const beforeSplit=await evaluate(`window.lecturerRows.get('${departmentId}').getAttribute('transform')`);
  await evaluate("(()=>{const step=document.querySelector('#lecturer-story .step[data-scene=\"1\"]');window.scrollTo(0,step.getBoundingClientRect().top+scrollY-innerHeight*.35)})()");
  await waitFor("document.querySelector('#lecturer-story .step.is-active')?.dataset.scene === '1'");
  await new Promise(r=>setTimeout(r,300));
  assert.equal(await evaluate(`window.lecturerRows.get('${departmentId}').getAttribute('transform')`),beforeSplit,'Departments expanded before the campus fade finished');
  assert.equal(await evaluate(`window.lecturerRows.get('${departmentId}').getAttribute('opacity')`),'0');
  assert.equal(await evaluate("window.lecturerRows.get('uc:santa barbara').getAttribute('opacity')"),'0');
  assert.equal(await evaluate("window.lecturerRows.get('uc:berkeley').getAttribute('opacity')"),'1');
  await new Promise(r=>setTimeout(r,350));
  assert.notEqual(await evaluate(`window.lecturerRows.get('${departmentId}').getAttribute('transform')`),beforeSplit,'Department bars did not separate from Berkeley');
  assert.ok(await evaluate(`(()=>{const opacity=+window.lecturerRows.get('${departmentId}').getAttribute('opacity');return opacity>0&&opacity<1})()`),'Split should still be animating');
  await scrollScene(0);
  assert.equal(await evaluate(`window.lecturerRows.get('${departmentId}').getAttribute('opacity')`),'0');
  assert.equal(await evaluate("document.querySelectorAll('#lecturer-story .story-row').length"),9);
  await evaluate("document.querySelector('#lecturer-story .story-row').focus()");
  assert.ok(await evaluate("!document.querySelector('#lecturer-story-tooltip').hidden && document.querySelector('#lecturer-story-tooltip').textContent.includes('5 years after graduation')"));
  await evaluate("document.querySelector('#lecturer-story .story-row').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
  assert.equal(await evaluate("document.querySelector('#lecturer-story .story-row').getAttribute('aria-pressed')"),'true');
  await evaluate("document.querySelector('#lecturer-story .story-row').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  assert.equal(await evaluate("document.querySelector('#lecturer-story-tooltip').hidden"),true);
  await scrollScene(1);
  const checkHorizon=async value=>{
    assert.equal(await evaluate("document.querySelector('#lecturer-horizon :checked').value"),value);
    assert.ok(await evaluate(`(()=>{
      const horizon=${JSON.stringify(value)};
      const zero=+document.querySelector('#lecturer-story .gap-zero').getAttribute('x1');
      for(const row of document.querySelectorAll('#lecturer-story .story-row')) {
        for(const [kind,key,year] of [['one','gap1','1'],['five','gap5','5']]) {
          const bar=row.querySelector('.'+kind+'-bar'),label=row.querySelector('.'+kind+'-gap-value');
          const visible=(horizon==='both'||horizon===year)&&row.__data__[key]!==null;
          if(+bar.getAttribute('opacity')!==+visible || +label.getAttribute('opacity')!==+visible)return false;
          if(!visible)continue;
          const x=+bar.getAttribute('x'),width=+bar.getAttribute('width');
          if(Math.abs((row.__data__[key]>=0?x:x+width)-zero)>.1)return false;
          if(horizon!=='both' && +bar.getAttribute('y')!==-3.5)return false;
        }
      }
      return true;
    })()`),'Horizon toggle must show the selected gap and value');
  };
  const selectHorizon=async value=>{
    await evaluate(`document.querySelector('#lecturer-horizon input[value="${value}"]').click()`);
    await new Promise(r=>setTimeout(r,1000));
    await checkHorizon(value);
  };
  const gapAxisBefore=await evaluate("document.querySelector('#lecturer-story .dollar-axis').textContent");
  await selectHorizon('1');
  // Native radio arrows support keyboard changes without custom key handling.
  await evaluate("document.querySelector('#lecturer-horizon input[value=\"1\"]').focus()");
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  await new Promise(r=>setTimeout(r,1000));
  await checkHorizon('5');
  assert.equal(await evaluate("document.querySelector('#lecturer-story .dollar-axis').textContent"),gapAxisBefore,'Horizon changes must retain the common gap scale');
  await scrollScene(2);
  await checkHorizon('5');
  await scrollScene(3);
  assert.equal(await evaluate("document.querySelector('#lecturer-horizon').disabled"),true);
  assert.ok(await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].every(row=>+row.querySelector('.one-bar').getAttribute('opacity')===1)"),'Year-five selection must not hide lecturer-share bars');
  await scrollScene(-1);
  assert.equal(await evaluate("document.querySelector('#lecturer-horizon').disabled"),true);
  assert.ok(await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].every(row=>+row.querySelector('.one-bar').getAttribute('opacity')===1 && +row.querySelector('.five-bar').getAttribute('opacity')===1)"),'Pay opening must keep both earnings dots');
  await scrollScene(1);
  await checkHorizon('5');
  await selectHorizon('both');
  await scrollScene(5);
  for(const selected of ['1','5','both']) {
    await selectHorizon(selected);
    const actual=await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].sort((a,b)=>a.transform.baseVal.consolidate().matrix.f-b.transform.baseVal.consolidate().matrix.f).map(row=>row.dataset.rowId)");
    assert.deepEqual(actual,campusExtremes(expectedStory.gapCampuses,selected).map(row=>`${row.system}:${row.key}`));
  }
  await scrollScene(4);
  await checkHorizon('both');
  await scrollScene(1);
  const storyDesktop=await cdp('Page.captureScreenshot',{format:'png'});
  await writeFile(join(root,'.cache/lecturer-story-desktop.png'),Buffer.from(storyDesktop.data,'base64'));
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const index of [-1,4,5,0,1,2,3,2,1]) {
    await scrollScene(index);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),'Story overflows mobile viewport');
    assert.ok(await evaluate("(()=>{const box=document.querySelector('#lecturer-story-chart');return box.scrollHeight<=box.clientHeight+1 && box.scrollWidth<=box.clientWidth+1})()"),'Mobile story panels must fit without inner scrollbars');
    if(index===2) {
      const closeup=await cdp('Page.captureScreenshot',{format:'png'});
      await writeFile(join(root,'.cache/lecturer-story-comparison-mobile.png'),Buffer.from(closeup.data,'base64'));
    }
    if(index===3) {
      await checkSharesFit();
      const shares=await cdp('Page.captureScreenshot',{format:'png'});
      await writeFile(join(root,'.cache/lecturer-shares-mobile.png'),Buffer.from(shares.data,'base64'));
    }
    if(index===4 || index===5) {
      await evaluate("document.querySelector('#lecturer-estimate-note button').click()");
      assert.equal(await evaluate("document.querySelector('#lecturer-estimate-disclaimer').hidden"),false);
      assert.ok(await evaluate("(()=>{const bounds=document.querySelector('#lecturer-estimate-disclaimer').getBoundingClientRect();return bounds.left>=0&&bounds.right<=innerWidth&&bounds.top>=0&&bounds.bottom<=innerHeight})()"));
      await evaluate("document.querySelector('#lecturer-estimate-note button').click()");
      const model=await cdp('Page.captureScreenshot',{format:'png'});
      await writeFile(join(root,`.cache/lecturer-model-${index}-mobile.png`),Buffer.from(model.data,'base64'));
    }
  }
  assert.equal(await evaluate("document.querySelector('#lecturer-chart-pages').hidden"),false);
  const firstPage=await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].map(row=>row.dataset.rowId)");
  await evaluate("document.querySelector('#lecturer-chart-next').click()");
  await new Promise(r=>setTimeout(r,1000));
  assert.notDeepEqual(await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].map(row=>row.dataset.rowId)"),firstPage);
  assert.ok(await evaluate("document.querySelector('#lecturer-chart-page').textContent.includes('/ 10')"));
  await evaluate("document.querySelector('#lecturer-chart-prev').click()");
  await new Promise(r=>setTimeout(r,1000));
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#lecturer-story .story-row')].map(row=>row.dataset.rowId)"),firstPage);
  await selectHorizon('1');
  await selectHorizon('5');
  await selectHorizon('both');
  await evaluate("document.querySelector('#lecturer-story .graphic').scrollTop=0;document.querySelector('#lecturer-story .story-row').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  assert.equal(await evaluate("document.querySelector('#lecturer-story-tooltip').hidden"),false);
  await evaluate("document.querySelector('#lecturer-story .story-row').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  const storyMobile=await cdp('Page.captureScreenshot',{format:'png'});
  await writeFile(join(root,'.cache/lecturer-story-mobile.png'),Buffer.from(storyMobile.data,'base64'));
  assert.equal(await evaluate("document.querySelector('#lecturer-story .card a').getAttribute('href')"),'lecturer/comparisons.html');
  assert.ok(await evaluate("document.querySelector('#lecturer-share-source').textContent.includes('CSU lecturer percentages:') && document.querySelector('#lecturer-share-source a').href.includes('/csu-faculty')"));
  for(const pathname of ['/','/pay-gap-explorer/','/methodology/','/lecturer/comparisons.html']) {
    assert.ok(await evaluate(`(async()=>{const response=await fetch(${JSON.stringify(pathname)});const doc=new DOMParser().parseFromString(await response.text(),'text/html');return [...doc.querySelectorAll('.site-nav a')].some(link=>link.textContent.trim()==='Lecturer Interactive' && new URL(link.getAttribute('href'),location.origin+${JSON.stringify(pathname)}).pathname==='/lecturer/comparisons.html')})()`),'Lecturer navigation link missing from '+pathname);
  }
  assert.deepEqual(errors,[]);
  console.log('Browser smoke passed: system-first story transitions into UC and ends in campus percentages, supplied copy preserved, exact disclaimer on hover/focus/tap, horizon controls, chart fitting/paging, navigation, existing explorer interactions, mobile/reduced motion, no runtime exceptions. Screenshots in .cache/.');
}finally{
  if(ws) ws.close();
  chrome.kill(); server.close();
}
