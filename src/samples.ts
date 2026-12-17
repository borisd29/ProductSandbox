import type {Grid} from './files.ts'
import {groups} from './schema.ts'
import {priorities,type Workspace,type Item} from './model.ts'
import {portalRequirements} from './requirements.ts'
const titles=[
  'Employee onboarding','Single sign-on for enterprise teams','Import new hires from HR','Start an onboarding checklist','Send first-day reminders','Recover expired invitation links',
  'Software access requests','Set role-based access rules','Request licensed software','Route approvals to team managers','Notify applicants of decisions','Prevent duplicate requests',
  'Service reporting','Export reports to CSV','Track request resolution times','Filter reports by department','Review approval audit history','Correct time zones in audit logs',
  'Employee preferences','Choose notification channels','Navigate forms using the keyboard','Announce validation errors to screen readers','Set preferred language','Restore saved notification settings'
]
export function priorityDemo():Workspace{
  const items=titles.map((title,n):Item=>{
    const epic=n%6===0
    return {id:n+1,title,hours:[16,12,undefined,28,8,6][n%6],customKey:'LAB-'+(n+1),priority:priorities[n%5],points:epic?13:[1,3,5,8,2][n%5],value:25+n*17%76,
      info:{key:'LAB-'+(n+1),type:epic?'Epic':n%6===5?'Bug':n%6===4?'Task':'Story',parent:epic?'':'LAB-'+(n-n%6+1),
        depends:n===1?'LAB-8':n%6===3?'LAB-'+n:'',release:n<12?'Spring':'Summer',status:n%3?'Open':'In progress',
        reach:n%7?String((n+2)*120):'',impact:['3','2','1','0.5'][n%4],confidence:String(50+n*7%51),
        effort:String(n%5+1),effortUnit:'Person-months',iceImpact:String(n%9+1),iceConfidence:String(10-n%6),ease:String(9-n%8),
        wsValue:String([3,5,8][n%3]),size:String([5,2,8,3][n%4]),criticality:String([8,3,2][n%3]),risk:n%8?'5':'',
        moscow:groups[n%4],customer:String(n%10+1),complexity:String(1+n*3%10)}}
  })
  const {login,report}=portalRequirements()
  items[1].spec=login
  items[13].spec=report
  return {items,nextId:25,active:0,scenarios:['Spring','Summer'].map((name,n)=>({name,unit:'points',scope:items.slice(n*12+1,n*12+6).map(i=>i.id),pointCapacity:n?24:16,hourCapacity:120}))}
}
const standard=[['Issue key','Issue id','Summary','Issue Type','Priority','Status','Story Points','Business Value','Acceptance Criteria'],
  ['ABC-1','201','Guest checkout','Story','High','Open','5','80','Given a guest When payment succeeds Then send a receipt'],
  ['ABC-2','202','Fix duplicate receipts','Bug','Highest','In progress','3','95','']]
// Reuse the same source identities across formats so an update is safe to rehearse.
const portal=[
  ['Issue key','Issue id','Project key','Summary','Issue Type','Priority','Status','Story Points','Business Value','Is blocked by','Reach','Impact','Confidence','Acceptance Criteria'],
  ['ESS-21','9021','ESS','Request access to design software','Story','High','Open','5','80','ESS-22','640','2','80%','Given a signed-in employee When a request is submitted Then a tracking number is shown'],
  ['ESS-22','9022','ESS','Assign a department approver','Task','Highest','In progress','3','95','','900','3','90%',''],
  ['ESS-23','9023','ESS','Notify employees of approval decisions','Story','Medium','Open','3','60','ESS-22','510','1','70%',''],
  ['ESS-24','9024','ESS','Prevent duplicate software requests','Bug','High','Open','2','70','ESS-21','220','2','75%',''],
  ['ESS-25','9025','ESS','Report license usage by department','Story','Low','Open','8','45','','','1','50%','']
]
export const portalSamples:Record<string,string>={'portal.csv':'Jira CSV','portal-custom.csv':'Custom fields CSV','portal.xlsx':'Excel backlog','portal-updated.csv':'Updated Jira CSV'}
export const examples:Record<string,Grid>={
  'portal.csv':portal,'portal.xlsx':portal,
  'portal-custom.csv':portal.map((r,j)=>[...r.map((v,k)=>!j&&[7,8].includes(k)?'Custom field ('+v+')':v),j?'Access services':'customfield_10123']),
  'portal-updated.csv':portal.map((r,j)=>r.map((v,k)=>j===1&&k===7?'8':j===2&&k===6?'Done':v)),
  'jira.csv':standard,'custom.csv':[['Summary','Custom field (Story Points)','customfield_10016','Custom field (Business Value)'],['Trial reminder','5','8','75']],
  'semicolon.csv':standard,'backlog.xlsx':standard,
  'repeated.csv':[['Issue key','Summary','Labels','Labels','Sprint','Sprint'],['CMP-1','Manage access','Admin','Security','Cycle A','Cycle B']],
  'duplicates.csv':[...standard,standard[1]],'missing.csv':[...standard,['ABC-3','203','','Bug']],
  'updated.csv':[standard[0],['ABC-1','201','Guest checkout with email','Story','High','Done','8','85',''],standard[2]],
  'cyrillic.csv':[['Заглавие','Описание','Бизнес стойност'],['Нов отчет','Месечни приходи','72']],
  'template.csv':[['External ID','Title','Description','Priority','Business value','Story points','Reach','Impact','Confidence','Effort','Acceptance criteria']]
}
