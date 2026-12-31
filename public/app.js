const $ = id => document.getElementById(id);
const header = 'employee_id,first_name,last_name,email,department,status\n';
const onboarding = header + '1001,Alex,Rivera,alex@example.test,Operations,active\n1002,Morgan,Lee,morgan@example.test,Engineering,active\n1003,Jordan,Patel,jordan@example.test,Finance,active\n';
const moved = onboarding.replace('Operations,active', 'Operations,terminated').replace('Engineering,active', 'Operations,active');
const enrollment = header + '2001,Jamie,Kim,jamie@example.test,Engineering,active\n';
const paneCopy = {
  import: ['Import roster', 'Start with your roster.', 'Review every change before it reaches an employee account.'],
  employees: ['Employees', 'Accounts, ready for work.', 'Track account status and help employees finish enrollment.'],
  activity: ['Activity', 'Every import, in one place.', 'Review results, inspect changes, and recover failed operations.'],
  connection: ['Connection', 'Your identity provider.', 'Check the local Keycloak connection and setup details.'],
};
const labels = {preview:'Awaiting approval',running:'Applying changes',complete:'Verified',needs_review:'Needs attention',pending:'Planned',done:'Verified',failed:'Failed'};
const enrollmentLabels = {enrolled:'Setup complete',actions_pending:'Actions pending',disabled:'Disabled',invited:'Email sent',not_invited:'Not invited',delivery_unknown:'Delivery uncertain'};
let selected = null, busy = false, directoryData = null, jiraConfigured = false;
$('csv').value = onboarding;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function badge(text, kind = '') {return node('span', text, 'badge ' + kind);}
function showPane(name, focus = false) {
  if (!paneCopy[name]) name = 'import';
  document.querySelectorAll('.pane').forEach(pane => {pane.hidden = pane.id !== 'pane-' + name;});
  document.querySelectorAll('[data-pane]').forEach(button => {
    const active = button.dataset.pane === name;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');
  });
  [$('breadcrumb').textContent, $('page-title').textContent, $('page-description').textContent] = paneCopy[name];
  if (focus) $('main').focus({preventScroll:true});
}
document.querySelectorAll('[data-pane]').forEach(button => button.addEventListener('click', () => showPane(button.dataset.pane, true)));
function stage(current) {
  for (let i=1;i<=4;i++) {
    const item=$('step-'+i);
    item.classList.toggle('finished',i<current);
    if(i===current)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  }
}
function message(text, error = false) {
  $('status').hidden = !text;
  $('status').textContent = text;
  $('status').classList.toggle('error',error);
}
function updateApproval() {
  $('execute').disabled = busy || !selected || selected.status==='complete' || $('confirm').value!=='APPLY';
}
$('confirm').addEventListener('input',updateApproval);
function invalidate() {selected=null;$('review').hidden=true;stage(1);updateApproval();}
$('csv').addEventListener('input', () => {invalidate();$('roster-source').textContent='Edited roster · ready to preview';});
function loadSample(csv, name) {
  if(busy)return;
  invalidate();$('csv').value=csv;$('roster-source').textContent=name+' · sample roster';
  message('Sample loaded. Preview it before applying any changes.');
}
$('sample').onclick=()=>loadSample(onboarding,'onboarding.csv');
$('changes').onclick=()=>loadSample(moved,'changes.csv');
$('enrollment-sample').onclick=()=>loadSample(enrollment,'enrollment.csv');
async function api(path,body) {
  const res=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json','X-RosterFlow':'local'},body:JSON.stringify(body)}:{});
  const data=await res.json();if(!res.ok)throw Error(data.error||'Request failed');return data;
}
function render(batch) {
  selected=batch;$('review').hidden=false;
  $('batch-state').textContent=labels[batch.status]||batch.status;
  $('batch-state').className='badge '+(batch.status==='needs_review'?'warning':batch.status==='complete'?'':'neutral');
  const changed=batch.rows.filter(row=>row.actions.length).length;
  const done=batch.rows.filter(row=>row.status==='done').length;
  const failed=batch.rows.filter(row=>row.status==='failed').length;
  $('summary').textContent=`${batch.rows.length} employees · ${changed} with changes · ${done} verified${failed?' · '+failed+' need attention':''}`;
  $('rows').replaceChildren();
  for(const row of batch.rows) {
    const tr=node('tr'),employee=node('td',row.desired.first_name+' '+row.desired.last_name);
    employee.append(node('small','ID '+row.desired.employee_id));tr.append(employee,node('td',row.desired.department),node('td',row.actions.join(' · ')||'No changes'));
    const result=node('td');result.append(badge(labels[row.status]||row.status,row.status==='failed'?'error':row.status==='done'?'':'neutral'));
    if(row.error)result.append(node('small',row.error));tr.append(result);$('rows').append(tr);
  }
  $('audit').replaceChildren();
  for(const event of batch.audit){$('audit').append(node('li',new Date(event.at).toLocaleTimeString()+' · '+event.event));}
  $('approval').hidden=batch.status==='complete';$('completion').hidden=batch.status!=='complete';
  $('confirm').value='';$('execute').textContent=batch.status==='needs_review'?'Approve retry':'Approve & apply';
  $('jira-track-batch').hidden=!jiraConfigured||batch.status!=='needs_review';
  stage(batch.status==='complete'?4:2);updateApproval();
}
async function history() {
  const data=await api('/api/batches');
  $('mode').textContent=data.mode==='demo'?'Demo · simulated accounts':'Keycloak · local realm';
  $('history').replaceChildren();
  for(const batch of data.batches) {
    const button=node('button',undefined,'history');
    const text=node('span',new Date(batch.created).toLocaleString());
    text.append(node('small',`${batch.rows.length} employees · ${batch.rows.filter(row=>row.status==='done').length} verified · ${batch.mode}`));
    button.append(text,badge(labels[batch.status]||batch.status,batch.status==='needs_review'?'warning':batch.status==='complete'?'':'neutral'));
    button.onclick=()=>{render(batch);showPane('import');$('review-title').focus();};$('history').append(button);
  }
  if(!data.batches.length)$('history').append(node('p','Your import history will appear here after your first preview.','empty'));
  await refreshConnection();await refreshSlack();await refreshJira();
}
async function run(fn) {
  if(busy)return;busy=true;
  const controls=['preview','upload','csv','sample','changes','enrollment-sample','confirm'];
  controls.forEach(id=>{$(id).disabled=true;});updateApproval();
  try{await fn();}catch(error){message(error.message,true);$('status').focus();}
  finally{busy=false;controls.forEach(id=>{$(id).disabled=false;});$('preview').textContent='Preview changes →';updateApproval();if(directoryData)drawDirectory();}
}
$('upload').onchange=()=>run(async()=>{
  const file=$('upload').files[0];if(!file)return;
  if(file.size>64000)throw Error('CSV must be under 64 KB');
  invalidate();$('csv').value=await file.text();$('roster-source').textContent=file.name;
  message('Roster loaded. Preview to see which accounts will change.');
});
$('preview').onclick=()=>run(async()=>{
  $('preview').textContent='Comparing accounts…';message('Comparing your roster with the identity provider…');
  render(await api('/api/preview',{csv:$('csv').value}));
  message('Plan ready. Review the changes below; no accounts have changed.');$('review-title').focus();
  await history();
});
$('execute').onclick=()=>run(async()=>{
  if(!selected)throw Error('Preview a roster first');
  stage(3);$('execute').textContent='Applying & verifying…';message('Applying the approved changes and checking each account…');
  try {
    const batch=await api(`/api/batches/${selected.id}/execute`,{confirm:$('confirm').value});render(batch);
    message(batch.status==='complete'?'Account changes verified. Open Employees to track enrollment.':'Some employees need attention. Review the errors before approving a retry.',batch.status!=='complete');
    await history();
  }catch(error){stage(2);$('execute').textContent=selected.status==='needs_review'?'Approve retry':'Approve & apply';throw error;}
});
$('go-employees').onclick=()=>{showPane('employees',true);refreshConnection();};
$('refresh-history').onclick=()=>run(history);
function drawDirectory() {
  const data=directoryData;
  const users=data?.connected?data.employees:[];
  const query=$('employee-search').value.trim().toLowerCase(),filter=$('employee-filter').value;
  const matches=users.filter(user=>{
    const match=filter==='all'||filter==='enabled'&&user.enabled||filter==='disabled'&&!user.enabled||filter==='enrolled'&&user.enrollment?.state==='enrolled'||filter==='pending'&&user.enabled&&user.enrollment&&user.enrollment.state!=='enrolled';
    return match&&[user.name,user.username,user.email,...user.groups].join(' ').toLowerCase().includes(query);
  });
  $('directory').replaceChildren();
  for(const user of matches) {
    const tr=node('tr'),name=node('td',user.name);name.append(node('small',user.username),node('small',user.email));
    const account=node('td');account.append(badge(user.enabled?'Enabled':'Disabled',user.enabled?'':'neutral'));
    const group=node('td',user.groups.map(g=>g.replace(/^rf-/, '')).join(', ')||'—');
    const enroll=node('td'),state=user.enrollment?.state;enroll.append(badge(enrollmentLabels[state]||'Demo account',state==='enrolled'?'':state==='delivery_unknown'?'warning':'neutral'));
    const action=node('td');
    if(data.mode==='keycloak'&&user.enrollment?.canSend) {
      const button=node('button',state==='not_invited'?'Send welcome email':'Resend email','secondary');
      button.disabled=busy;
      button.onclick=()=>run(async()=>{
        if(!window.confirm(`Send a welcome email to ${user.email}? It will be captured in the local test inbox.`))return;
        const result=await api('/api/employees/'+encodeURIComponent(user.employeeId)+'/enroll',{confirm:'SEND'});
        await history();message(result.sent?'Welcome email sent. Open the welcome email inbox to continue enrollment.':'No email sent. This account already has a password or has completed setup.');
      });action.append(button);
    }else action.textContent='—';
    tr.append(name,account,group,enroll,action);$('directory').append(tr);
  }
  $('directory-empty').hidden=matches.length>0;
  $('directory-empty').textContent=!data?.connected?'Connect the identity provider to check employee accounts.':users.length?'No employees match these filters.':'No accounts yet. Apply a roster to get started.';
}
$('employee-search').addEventListener('input',drawDirectory);
$('employee-filter').addEventListener('change',drawDirectory);
let checking=false;
async function refreshConnection() {
  if(checking)return;checking=true;
  $('refresh-connection').disabled=true;$('refresh-directory').disabled=true;
  try {
    const data=await api('/api/connection');directoryData=data;window.RosterCharts.render(data);
    const real=data.mode==='keycloak';
    $('connection-state').textContent=data.connected?(real?'Keycloak connected · rosterflow realm':'Demo mode · simulated accounts'):'Identity provider unavailable';
    $('connection-state').className=data.connected&&real?'connected':'';
    $('connection-pill').textContent=data.connected?(real?'● Keycloak connected':'Demo mode'):'Connection unavailable';
    $('connection-pill').className='badge '+(!data.connected?'error':real?'':'neutral');
    $('connection-help').textContent=data.error||(real?'Account changes and enrollment use your local Keycloak realm.':'Demo mode simulates accounts. Connect Keycloak to test real account creation and enrollment.');
    $('connection-setup').open=!real||!data.connected;
    $('keycloak-admin').hidden=!real;if(data.adminUrl)$('keycloak-admin').href=data.adminUrl;
    $('mail-inbox').hidden=!real;$('employee-signin').hidden=!real;
    if(data.signInUrl)$('employee-signin').href=data.signInUrl;
    $('enrollment-help').textContent=real?'Welcome emails go to the local Mailpit inbox. Employees follow the link to verify their address and choose a password.':'Demo accounts are simulated. Connect Keycloak to send welcome emails and test enrollment.';
    $('directory-help').textContent=data.connected?(real?'Live Keycloak data · accounts from recent imports only':'Simulated accounts · recent imports only'):'Accounts unavailable. No simulated fallback is used.';
    $('checked-at').textContent='Checked '+new Date(data.checkedAt).toLocaleTimeString();drawDirectory();
  }catch(error){
    directoryData=null;window.RosterCharts.render(null);drawDirectory();$('connection-state').textContent='Connection check failed';$('connection-help').textContent=error.message;
    $('connection-pill').textContent='Connection unavailable';$('connection-pill').className='badge error';
    ['keycloak-admin','mail-inbox','employee-signin'].forEach(id=>{$(id).hidden=true;});
    $('directory-help').textContent='Previous results cleared. Refresh to try again.';$('checked-at').textContent='';
  }finally{checking=false;$('refresh-connection').disabled=false;$('refresh-directory').disabled=false;}
}
$('refresh-connection').onclick=refreshConnection;
$('refresh-directory').onclick=refreshConnection;
stage(1);history().catch(error=>message(error.message,true));

// Chart legends filter the directory without changing the snapshot totals.
document.querySelectorAll('[data-chart-filter]').forEach(button=>button.addEventListener('click',()=>{
  $('employee-filter').value=button.dataset.chartFilter;
  $('employee-search').value='';drawDirectory();$('employee-search').focus();
}));

async function refreshSlack(){
  $('refresh-slack').disabled=true;
  try{
    const data=await api('/api/slack');
    $('slack-state').textContent=data.configured?'Webhook configured · delivery confirmed only after Slack accepts a message':'Not connected · add SLACK_WEBHOOK_URL to .env';
    $('slack-deliveries').replaceChildren();
    for(const delivery of data.deliveries){
      const row=node('div',undefined,'slack-delivery');
      const text=node('div',delivery.state==='sending'?'Delivery uncertain after interruption':delivery.state.replaceAll('_',' '));
      text.append(node('small',delivery.updated_at+' · '+delivery.attempts+' attempts'));
      if(delivery.error)text.append(node('small',delivery.error));row.append(text);
      if(data.configured&&delivery.state!=='sent'){
        const button=node('button','Retry notification','secondary');button.disabled=Date.now()<delivery.next_attempt;
        if(button.disabled)text.append(node('small','Retry after '+new Date(delivery.next_attempt).toLocaleTimeString()+' · refresh this list when ready'));
        button.onclick=()=>run(async()=>{if(!window.confirm('Check Slack first: retrying an uncertain delivery can post a duplicate. Send again?'))return;await api('/api/slack/'+delivery.id+'/retry',{confirm:'SEND'});await refreshSlack();});row.append(button);
      }
      $('slack-deliveries').append(row);
    }
  }catch(error){$('slack-state').textContent='Slack status unavailable';$('slack-deliveries').replaceChildren();}
  finally{$('refresh-slack').disabled=false;}
}
$('refresh-slack').onclick=refreshSlack;
refreshSlack();

async function syncJira(batchId){
  if(!window.confirm('Create or reconcile a Jira follow-up for this batch? Employee details stay in RosterFlow.'))return;
  await api('/api/jira/'+batchId+'/sync',{confirm:'TRACK'});await refreshJira();
  message('Jira follow-up checked. Review its state under Connection.');
}
$('jira-track-batch').onclick=()=>run(async()=>{if(selected)await syncJira(selected.id);});
async function refreshJira(){
  $('refresh-jira').disabled=true;
  try{
    const data=await api('/api/jira');jiraConfigured=data.configured;
    $('jira-state').textContent=data.error|| (data.configured?'Jira configured · ticket creation is confirmed only after the API accepts it':'Not configured · optional personal Jira test project');
    $('jira-followups').replaceChildren();
    for(const item of data.followups){
      const row=node('div',undefined,'slack-delivery'),info=node('div','Batch '+item.batch_id.slice(0,8)+' · '+item.state.replaceAll('_',' '));
      info.append(node('small',item.updated_at));if(item.error)info.append(node('small',item.error));
      info.append(node('small','Jira label: '+item.label));
      if(item.next_attempt>Date.now())info.append(node('small','Retry after '+new Date(item.next_attempt).toLocaleString()));
      if(item.url){const link=node('a',item.issue_key+' ↗');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';info.append(link);}
      row.append(info);
      if(data.configured){const button=node('button',item.issue_key?'Sync follow-up':'Check / retry','secondary');button.disabled=Date.now()<item.next_attempt;button.onclick=()=>run(()=>syncJira(item.batch_id));row.append(button);}
      $('jira-followups').append(row);
    }
    $('jira-track-batch').hidden=!jiraConfigured||!selected||selected.status!=='needs_review';
  }catch(error){jiraConfigured=false;$('jira-state').textContent='Jira status unavailable';$('jira-followups').replaceChildren();$('jira-track-batch').hidden=true;}
  finally{$('refresh-jira').disabled=false;}
}
$('refresh-jira').onclick=refreshJira;
refreshJira();
