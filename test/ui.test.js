import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(id=''){this.id=id;this.children=[];this.hidden=false;this.disabled=false;this.value='';this.attrs={};this.handlers={};this.dataset={};this.classes=new Set();this.classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};}
  set textContent(value){this.text=String(value);this.children=[];}
  get textContent(){return (this.text||'')+this.children.map(child=>child.textContent).join('');}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;this.text='';}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];}
  addEventListener(name,fn){this.handlers[name]=fn;}
  focus(){this.focused=true;}
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('workspace navigation, approval, roster edits, search, enrollment actions, and failed refresh',async()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const ids=new Map([...html.matchAll(/id="([^"]+)"/g)].map(match=>[match[1],new Element(match[1])]));
  assert.equal(ids.size,[...html.matchAll(/id="([^"]+)"/g)].length,'Unique IDs');
  const $=id=>{assert(ids.has(id),'Missing element '+id);return ids.get(id);};
  const nav=['import','employees','activity','connection'].map(name=>{const el=new Element();el.dataset.pane=name;return el;});
  const chartButtons=[...html.matchAll(/data-chart-filter="([^"]+)"/g)].map(match=>{const el=new Element();el.dataset.chartFilter=match[1];return el;});
  let batch=null,failConnection=false;const calls=[];
  const fixture={mode:'keycloak',connected:true,checkedAt:new Date().toISOString(),adminUrl:'http://127.0.0.1:8080/admin/',signInUrl:'http://127.0.0.1:8080/realms/rosterflow/account/',employees:[
    {employeeId:'1001',name:'Alex Rivera',username:'employee-1001',email:'alex@example.test',enabled:true,groups:['rf-operations'],enrollment:{state:'enrolled',canSend:false}},
    {employeeId:'1002',name:'Morgan Lee',username:'employee-1002',email:'morgan@example.test',enabled:true,groups:['rf-engineering'],enrollment:{state:'actions_pending',canSend:false}},
    {employeeId:'1003',name:'Jamie Kim',username:'employee-1003',email:'jamie@example.test',enabled:true,groups:['rf-finance'],enrollment:{state:'invited',canSend:true}},
  ]};
  const fetcher=async(path,options)=>{calls.push(path);let data;
    if(path==='/api/batches')data={mode:'keycloak',batches:batch?[batch]:[]};
    else if(path==='/api/connection'){if(failConnection)throw Error('Offline');data=fixture;}
    else if(path==='/api/preview'){batch={id:'test-batch',status:'preview',mode:'keycloak',created:new Date().toISOString(),rows:[{desired:{employee_id:'1001',first_name:'Alex',last_name:'Rivera',department:'Operations'},actions:['Create account'],status:'pending'}],audit:[]};data=batch;}
    else if(path.endsWith('/execute')){assert.equal(JSON.parse(options.body).confirm,'APPLY');batch={...batch,status:'complete',rows:batch.rows.map(row=>({...row,status:'done'}))};data=batch;}
    else if(path.endsWith('/enroll'))data={sent:true};else throw Error('Unexpected request '+path);
    return {ok:true,json:async()=>structuredClone(data)};
  };
  const document={getElementById:$,createElement:()=>new Element(),createElementNS:()=>new Element(),querySelectorAll:selector=>selector==='.pane'?['import','employees','activity','connection'].map(name=>$('pane-'+name)):selector==='[data-pane]'?nav:selector==='[data-chart-filter]'?chartButtons:[]};
  $('employee-filter').value='all';
  const context=vm.createContext({document,window:{confirm:()=>true},fetch:fetcher,Date,console});
  vm.runInContext(readFileSync(new URL('../public/charts.js',import.meta.url),'utf8'),context);
  vm.runInContext(readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),context);
  await tick();await tick();
  assert.equal($('stat-total').textContent,'3');assert.equal($('stat-pending').textContent,'2');assert.equal($('enrollment-percent').textContent,'33%');assert.equal($('department-chart').children.length,4);
  chartButtons.find(button=>button.dataset.chartFilter==='pending').handlers.click();assert.equal($('directory').children.length,2);assert.equal($('stat-total').textContent,'3');
  chartButtons.find(button=>button.dataset.chartFilter==='all').handlers.click();
  nav[1].handlers.click();assert.equal($('pane-employees').hidden,false);assert.equal($('pane-import').hidden,true);assert.equal(nav[1].attrs['aria-current'],'page');
  $('employee-search').value='finance';$('employee-search').handlers.input();assert.equal($('directory').children.length,1);assert.match($('directory').textContent,/Jamie/);
  $('employee-filter').value='enrolled';$('employee-filter').handlers.change();assert.equal($('directory').children.length,0);assert.equal($('directory-empty').hidden,false);
  $('employee-search').value='';$('employee-filter').value='all';$('employee-filter').handlers.change();
  await $('preview').onclick();assert.equal($('execute').disabled,true);
  $('confirm').value='APPLY';$('confirm').handlers.input();assert.equal($('execute').disabled,false);
  await $('execute').onclick();assert.equal($('completion').hidden,false);assert.equal($('approval').hidden,true);assert.equal($('step-4').attrs['aria-current'],'step');
  const emailButton=$('directory').children[2].children[4].children[0];assert.equal(emailButton.disabled,false,'Email actions re-enable after an async operation');
  await emailButton.onclick();assert(calls.includes('/api/employees/1003/enroll'));
  $('csv').handlers.input();assert.equal($('review').hidden,true);assert.equal($('step-1').attrs['aria-current'],'step');
  failConnection=true;await $('refresh-directory').onclick();assert.equal($('directory').children.length,0);assert.equal($('stat-total').textContent,'—');assert.equal($('enrollment-ring').children.length,0);assert.match($('connection-pill').textContent,/unavailable/);
});
