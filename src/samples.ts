import type {Grid} from './files.ts'
import {groups} from './schema.ts'
import {priorities,type Workspace,type Item} from './model.ts'
const titles=['Partner onboarding','Invite a supplier','Verify VAT number','Route duplicate signups','Save onboarding drafts','Fix expired invitation links','Purchase approvals','Delegate approvals','Add department spending caps','Audit approval changes','Notify finance of exceptions','Fix duplicate payment holds','Shipment tracking','Show carrier events','Detect missing scans','Send delivery reminders','Export delayed shipments','Correct local delivery dates','Supplier analytics','Compare lead times','Filter by region','Save dashboard views','Schedule monthly reports','Fix currency rounding','Customer support','Create a return label','Track refund progress','Route urgent requests','Escalate delayed refunds','Restore missing case notes']
export function priorityDemo():Workspace{
  const items=titles.map((title,n):Item=>{
    const epic=n%6===0
    return {id:n+1,title,customKey:'LAB-'+(n+1),priority:priorities[n%5],points:epic?13:[1,3,5,8,2][n%5],value:25+n*17%76,
      info:{key:'LAB-'+(n+1),type:epic?'Epic':n%6===5?'Bug':n%6===4?'Task':'Story',parent:epic?'':'LAB-'+(n-n%6+1),
        depends:n%6===3?'LAB-'+n:'',release:n<15?'Spring':'Summer',status:n%3?'Open':'In progress',
        reach:n%7?String((n+2)*120):'',impact:['3','2','1','0.5'][n%4],confidence:String(50+n*7%51),
        effort:String(n%5+1),effortUnit:'Person-months',iceImpact:String(n%9+1),iceConfidence:String(10-n%6),ease:String(9-n%8),
        wsValue:String([3,5,8][n%3]),size:String([5,2,8,3][n%4]),criticality:String([8,3,2][n%3]),risk:n%8?'5':'',
        moscow:groups[n%4],customer:String(n%10+1)}}
  })
  return {items,nextId:31,active:0,scenarios:['Spring','Summer'].map((name,n)=>({name,unit:'points',scope:items.slice(n*15+1,n*15+6).map(i=>i.id),pointCapacity:24,hourCapacity:120}))}
}
const standard=[['Issue key','Issue id','Summary','Issue Type','Priority','Status','Story Points','Business Value','Acceptance Criteria'],
  ['ABC-1','201','Guest checkout','Story','High','Open','5','80','Given a guest When payment succeeds Then send a receipt'],
  ['ABC-2','202','Fix duplicate receipts','Bug','Highest','In progress','3','95','']]
export const examples:Record<string,Grid>={
  'jira.csv':standard,'custom.csv':[['Summary','Custom field (Story Points)','customfield_10016','Custom field (Business Value)'],['Trial reminder','5','8','75']],
  'semicolon.csv':standard,'backlog.xlsx':standard,
  'repeated.csv':[['Issue key','Summary','Labels','Labels','Sprint','Sprint'],['CMP-1','Manage access','Admin','Security','Cycle A','Cycle B']],
  'duplicates.csv':[...standard,standard[1]],'missing.csv':[...standard,['ABC-3','203','','Bug']],
  'updated.csv':[standard[0],['ABC-1','201','Guest checkout with email','Story','High','Done','8','85',''],standard[2]],
  'cyrillic.csv':[['Заглавие','Описание','Бизнес стойност'],['Нов отчет','Месечни приходи','72']],
  'template.csv':[['External ID','Title','Description','Priority','Business value','Story points','Reach','Impact','Confidence','Effort','Acceptance criteria']]
}
