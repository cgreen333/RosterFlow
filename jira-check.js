import {DatabaseSync} from 'node:sqlite';
import {JiraFollowups} from './jira.js';

const db=new DatabaseSync(':memory:');
try {
  const jira=new JiraFollowups(db,{
    site:process.env.JIRA_SITE_URL,email:process.env.JIRA_EMAIL,token:process.env.JIRA_API_TOKEN,
    project:process.env.JIRA_PROJECT_KEY,issueTypeId:process.env.JIRA_ISSUE_TYPE_ID||'0',cloudId:process.env.JIRA_CLOUD_ID
  });
  if(!jira.configured)throw Error(jira.configurationError||'Add JIRA_SITE_URL, JIRA_EMAIL, JIRA_API_TOKEN, and JIRA_PROJECT_KEY to .env first.');
  let startAt=0,total=0;
  const types=[];
  do {
    const page=await jira.call(`/rest/api/3/issue/createmeta/${encodeURIComponent(jira.config.project)}/issuetypes?startAt=${startAt}&maxResults=100`);
    if(!Array.isArray(page.issueTypes)||!page.issueTypes.length)break;
    types.push(...page.issueTypes);startAt+=page.issueTypes.length;total=page.total||0;
  }while(startAt<total&&startAt<1000);
  console.table(types.filter(type=>!type.subtask).map(({id,name})=>({id,name})));
  if(!types.length)throw Error('No issue types returned. Check Create Issues permission for this project.');
  if(!process.env.JIRA_ISSUE_TYPE_ID)console.log('Choose a regular task type above and add its ID as JIRA_ISSUE_TYPE_ID in .env.');
  else if(!types.some(type=>type.id===process.env.JIRA_ISSUE_TYPE_ID&&!type.subtask))throw Error('The configured issue type is not an available regular task type.');
  else console.log('Issue type is available. Restart RosterFlow to use this configuration.');
  console.log('This check only reads metadata; no tickets were created.');
}catch(error){console.error(error.status?`Jira HTTP ${error.status}. Check the token, site, project permissions, and optional cloud ID.`:error.message);process.exitCode=1;}
finally{db.close();}
