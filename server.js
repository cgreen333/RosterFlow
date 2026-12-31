import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {DemoProvider,KeycloakProvider} from './providers.js';
import {Workflow} from './workflow.js';
import {SlackNotifications} from './slack.js';
import {JiraFollowups} from './jira.js';
import {inspectConnection} from './connection.js';
export function makeServer(flow){
  return http.createServer(async(req,res)=>{
    const send=(status,data,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});res.end(type==='application/json'?JSON.stringify(data):data);};
    try{
      if(!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host||''))return send(403,{error:'Local access only'});
      const url=new URL(req.url,'http://'+req.headers.host);
      if(req.method==='GET'){
        if(url.pathname==='/api/jira')return send(200,flow.jira?.status()||{configured:false,followups:[]});
        if(url.pathname==='/api/slack')return send(200,flow.notifications?.status()||{configured:false,deliveries:[]});
        if(url.pathname==='/api/connection')return send(200,await inspectConnection(flow));
        if(url.pathname==='/api/batches')return send(200,{mode:flow.provider.mode,batches:flow.list()});
        const files={'/':'index.html','/app.js':'app.js','/charts.js':'charts.js','/style.css':'style.css'};
        if(files[url.pathname]){const type=url.pathname.endsWith('.js')?'text/javascript':url.pathname.endsWith('.css')?'text/css':'text/html';return send(200,await readFile(new URL('./public/'+files[url.pathname],import.meta.url)),type);}
        return send(404,{error:'Not found'});
      }
      if(req.method!=='POST')return send(405,{error:'Method not allowed'});
      if(req.headers['x-rosterflow']!=='local'||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return send(403,{error:'Use the local application'});
      let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>70000)return send(413,{error:'Upload too large'});}
      const body=JSON.parse(raw);
      if(url.pathname==='/api/preview')return send(200,await flow.preview(body.csv));
      const jira=url.pathname.match(/^\/api\/jira\/([a-f0-9-]{36})\/sync$/);
      if(jira){if(!flow.jira?.configured)throw Error('Jira is not configured');if(body.confirm!=='TRACK')throw Error('Confirm Jira follow-up with TRACK');if(flow.busy)throw Error('Wait for the batch to finish');flow.busy=true;try{return send(200,await flow.jira.track(flow.get(jira[1]),{manual:true}));}finally{flow.busy=false;}}
      const slack=url.pathname.match(/^\/api\/slack\/([a-f0-9-]{36})\/retry$/);
      if(slack){if(!flow.notifications)throw Error('Slack is not configured');return send(200,await flow.notifications.retry(slack[1],body.confirm));}
      const employee=url.pathname.match(/^\/api\/employees\/([a-z0-9_-]{1,40})\/enroll$/);
      if(employee)return send(200,await flow.sendWelcome(employee[1],body.confirm));
      const match=url.pathname.match(/^\/api\/batches\/([a-f0-9-]{36})\/execute$/);
      if(match)return send(200,await flow.execute(match[1],body.confirm));
      return send(404,{error:'Not found'});
    }catch(e){send(400,{error:e instanceof SyntaxError?'Invalid JSON':e.message});}
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const mode=process.env.RF_MODE||'demo';if(!['demo','keycloak'].includes(mode))throw Error('RF_MODE must be demo or keycloak');
  const db=new DatabaseSync(process.env.RF_DB||`rosterflow-${mode}.db`);
  const provider=mode==='demo'?new DemoProvider(db):new KeycloakProvider({url:process.env.RF_KEYCLOAK_URL,secret:process.env.RF_CLIENT_SECRET});
  const flow=new Workflow(db,provider);
  flow.notifications=new SlackNotifications(db,process.env.SLACK_WEBHOOK_URL);
  flow.jira=new JiraFollowups(db,{site:process.env.JIRA_SITE_URL,email:process.env.JIRA_EMAIL,token:process.env.JIRA_API_TOKEN,project:process.env.JIRA_PROJECT_KEY,issueTypeId:process.env.JIRA_ISSUE_TYPE_ID,cloudId:process.env.JIRA_CLOUD_ID});
  const server=makeServer(flow);
  server.listen(3000,'127.0.0.1',()=>console.log(`RosterFlow ${mode} mode: http://127.0.0.1:3000`));
  server.on('error',e=>{console.error(e.message);db.close();process.exitCode=1;});
}
