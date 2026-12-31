(function () {
  function summarize(data) {
    if (!data?.connected) return null;
    const users=data.employees;
    const result={total:users.length,enabled:0,enrolled:0,pending:0,disabled:0,unknown:0,departments:[]};
    for(const user of users){
      if(!user.enabled){result.disabled++;continue;}
      result.enabled++;
      if(user.enrollment?.state==='enrolled')result.enrolled++;
      else if(user.enrollment)result.pending++;
      else result.unknown++;
    }
    result.percent=result.total?Math.round(result.enrolled/result.total*100):null;
    result.departments=['Operations','Engineering','Finance'].map(name=>({name,count:users.filter(user=>user.groups.includes('rf-'+name.toLowerCase())).length}));
    result.departments.push({name:'No department',count:users.filter(user=>!user.groups.some(g=>['rf-operations','rf-engineering','rf-finance'].includes(g))).length});
    return result;
  }
  function svgElement(tag,attributes={}){
    const element=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [name,value] of Object.entries(attributes))element.setAttribute(name,String(value));
    return element;
  }
  function graphic(label,viewBox){
    const svg=svgElement('svg',{viewBox,role:'img','aria-label':label});
    const title=svgElement('title');title.textContent=label;svg.append(title);return svg;
  }
  function render(data){
    const $=id=>document.getElementById(id),s=summarize(data);
    for(const id of ['enrollment-ring','department-chart','availability-chart'])$(id).replaceChildren();
    $('stat-total').textContent=s?s.total:'—';$('stat-active').textContent=s?s.enabled:'—';
    $('stat-enrolled').textContent=s?s.enrolled:'—';$('stat-pending').textContent=s?s.pending:'—';
    $('stat-disabled').textContent=s?s.disabled:'—';$('stat-unknown').textContent=s?s.unknown:'—';
    $('enrollment-percent').textContent=s?.percent===null||!s?'—':s.percent+'%';
    $('chart-source').textContent=!s?'Charts unavailable until the identity provider responds.':data.mode==='demo'?'Simulated accounts · recent imports only':'Live Keycloak snapshot · recent imports only';
    $('enrollment-caption').textContent=!s?'Waiting for account data':!s.total?'Apply a roster to start tracking enrollment':'of tracked accounts have completed setup';
    $('unknown-legend').hidden=!!s&&!s.unknown;
    if(!s)return;
    const ring=graphic(`Enrollment: ${s.enrolled} complete, ${s.pending} pending, ${s.disabled} disabled, ${s.unknown} without enrollment data. ${s.total} tracked accounts.`,'0 0 180 180');
    ring.append(svgElement('circle',{cx:90,cy:90,r:72,class:'ring-track'}));
    let offset=0;
    for(const [key,kind] of [['enrolled','complete'],['pending','pending'],['disabled','disabled'],['unknown','unknown']]){
      if(!s[key]||!s.total)continue;
      const part=s[key]/s.total*100;
      ring.append(svgElement('circle',{cx:90,cy:90,r:72,pathLength:100,'stroke-dasharray':`${part} ${100-part}`,'stroke-dashoffset':-offset,transform:'rotate(-90 90 90)',class:'ring-part '+kind}));offset+=part;
    }
    $('enrollment-ring').append(ring);
    for(const department of s.departments){
      const row=document.createElement('div');row.className='department-row';
      const head=document.createElement('div'),name=document.createElement('span'),count=document.createElement('strong');name.textContent=department.name;count.textContent=department.count;head.append(name,count);
      const bar=graphic(`${department.name}: ${department.count} of ${s.total} tracked accounts`,'0 0 300 8');
      bar.setAttribute('preserveAspectRatio','none');bar.append(svgElement('rect',{width:300,height:8,rx:4,class:'bar-track'}));
      bar.append(svgElement('rect',{width:s.total?department.count/s.total*300:0,height:8,rx:4,class:department.name==='No department'?'bar-unassigned':'bar-department'}));
      row.append(head,bar);$('department-chart').append(row);
    }
    const availability=graphic(`${s.enabled} enabled and ${s.disabled} disabled accounts`,'0 0 300 14');availability.setAttribute('preserveAspectRatio','none');
    availability.append(svgElement('rect',{width:300,height:14,rx:5,class:'bar-track'}));
    if(s.total){availability.append(svgElement('rect',{width:s.enabled/s.total*300,height:14,class:'bar-enabled'}));availability.append(svgElement('rect',{x:s.enabled/s.total*300,width:s.disabled/s.total*300,height:14,class:'bar-disabled'}));}
    $('availability-chart').append(availability);
  }
  window.RosterCharts={summarize,render};
})();
