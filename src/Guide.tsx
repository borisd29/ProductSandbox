import {scopeChecks} from './schema'
import { backlogValue, valueShare, itemKey } from './model'
import { capacityStatus, estimate, formatEffort, hoursPerDay, units, demo, formatUsage, scopedItems, summarize, type Item, type Scenario } from './model'

function Scenarios() {
  const descriptions = [
    'Mix access controls with reporting and everyday improvements. Leave room for unexpected work.',
    'Focus on larger customers who need secure access, auditing, bulk invitations and invoice reconciliation.',
    'Add CSV export and dashboard widgets to Enterprise essentials. See how much work would need to move out to fit.',
  ]
  return <>
    <p>A scenario saves a selection of backlog items and a team capacity. Every plan uses the same calculations. You choose the items yourself.</p>
    <p><strong>Original workspace examples</strong><br/>The separate employee portal demo uses Spring and Summer plans. Your edits may change these totals.</p>
    {demo.scenarios.map((plan, index) => {
      const stats = summarize(demo.items, plan)
      return <div key={plan.name} className="guide-example">
        <strong>{plan.name}</strong>
        <p>{descriptions[index]}</p>
        <small>{stats.effort} of {formatEffort(stats.capacity, plan.unit)} used ({capacityStatus(stats)})</small>
        <small>{valueShare(stats.value, backlogValue(demo.items))} of the original backlog value</small>
      </div>
    })}
    <p>Use <strong>New scenario</strong> to copy the active plan or start empty. All plans share one backlog. Editing an item changes its estimates everywhere.</p>
  </>
}

function TimeExample() {
  return <div className="guide-example">
    <strong>Where do the hours come from?</strong>
    <p>ScopeShift never converts story points to hours. The original demo assigns 8 story points each to single sign-on and custom dashboard widgets. Their separate time estimates are 32 and 36 man-hours, or 4 and 4.5 man-days.</p>
    <p>Only time units convert. Divide hours by {hoursPerDay} to get days. Multiply days by {hoursPerDay} to get hours. The initial 160 man-hours are a sample budget independent of the 40 story points.</p>
  </div>
}

function Effort() {
  return <>
    <p><strong>Story points</strong> help a team compare how much effort different items take to finish and test. There is no fixed conversion to hours.</p>
    <p>Choose a familiar completed task as a reference. If a simple CSV export took 3 story points, compare the new task with it. Consider the amount of work, technical complexity, dependencies and unknowns.</p>
    <dl className="guide-scale">
      <dt>1–2 story points</dt><dd>A small, familiar change, such as updating a label or adding a field.</dd>
      <dt>3 story points</dt><dd>A clear task like the reference export, with a known test path.</dd>
      <dt>5 story points</dt><dd>Several rules or edge cases, such as checking permissions for each role.</dd>
      <dt>8 story points</dt><dd>Work across systems, such as connecting a sign-in provider and testing failures.</dd>
      <dt>13+ story points</dt><dd>Large or uncertain work. Consider splitting it or investigating unknowns first.</dd>
    </dl>
    <p>These are suggested anchors. Agree on a scale with the team. Enter up to 999 points with at most two decimal places. Leave the estimate empty if it is unknown.</p>
    <TimeExample/>
  </>
}

function Time() {
  return <>
    <p>In <strong>Scenario settings</strong>, choose Man-days or Man-hours. Add the working time each person will spend on the item, including review and testing.</p>
    <p><strong>One man-hour</strong> is one hour of work by one person. <strong>One man-day</strong> is {hoursPerDay} man-hours in ScopeShift. Two people working four hours each contribute one man-day together.</p>
    <div className="guide-example">
      <strong>How much time is available?</strong>
      <p>Three people with five available days each give you 15 man-days. Reserve two man-days for support and enter 13 man-days or 104 man-hours.</p>
    </div>
    <p>For a task that needs 8 hours of development and 4 hours of testing, enter 12 man-hours or 1.5 man-days. Time measures total work, so it cannot predict the delivery date by itself.</p>
    <p>Switching between days and hours keeps the same effort. Story points have separate estimates and capacity. If an estimate is missing, choose <strong>Estimate</strong> in the backlog to enter it.</p>
    <TimeExample/>
  </>
}

function Value() {
  return <>
    <p><strong>Business value</strong> estimates how much an item helps customers or advances a product goal. You assign a whole number from 1 to 100. ScopeShift adds the scores you enter.</p>
    <p>Pick a band by the outcome you expect. Use the same goal and time period for all items.</p>
    <dl className="guide-scale">
      <dt>1–20</dt><dd>Minor polish with little effect on how people complete a task.</dd>
      <dt>21–40</dt><dd>A convenience that removes an occasional annoyance.</dd>
      <dt>41–60</dt><dd>A useful improvement that saves time on a recurring task.</dd>
      <dt>61–80</dt><dd>A substantial saving or fewer errors in an important workflow.</dd>
      <dt>81–100</dt><dd>Removes a critical blocker, protects a key account or addresses a major risk.</dd>
    </dl>
    <p>Start near the middle of the band. Move up for wider reach or strong evidence from usage, interviews or contracts. Move down for limited reach or uncertain demand. Estimate effort separately.</p>
    <p>Scores are planning judgments. A score of 80 does not imply twice the financial return of 40.</p>
  </>
}

type Plan = { items: Item[]; scenario: Scenario; prefix: string }

function Coverage({ items, scenario, prefix }: Plan) {
  if (!items.length) return <p>Add a backlog item to see how much of the total value your plan includes.</p>
  const stats = summarize(items, scenario)
  const total = backlogValue(items)
  if(!total)return <p>There are no business value scores yet. Use Add value in the backlog to rate an item from 1 to 100. The share appears once you have scored at least one item.</p>
  const inScope=new Set(scenario.scope)
  const remaining = items.filter(i => !inScope.has(i.id)).sort((a,b) => (b.value??-1) - (a.value??-1))
  const fits = items.some(i=>i.info?.parent||i.info?.epic||i.info?.depends||i.info?.blocks)?undefined:remaining.find(item => item.value!==undefined&&(estimate(item, scenario.unit) ?? Infinity) <= stats.remaining)
  return <>
    <div className="guide-example">
      <strong>{scenario.name} includes {valueShare(stats.value, total)} of the backlog’s estimated business value.</strong>
      <p>{stats.value} selected points ÷ {total} points across {items.filter(i=>i.value!==undefined).length} scored items × 100 = {valueShare(stats.value, total)}</p>
    </div>
    <p>This measures the share of the scores you assigned. It cannot predict revenue or guarantee benefits. Adding or rescoring backlog items can change the percentage. Search and filters have no effect.</p>
    {remaining.length ? <>
      <strong>Highest scoring items outside this plan</strong>
      {remaining.slice(0, 3).map(item => {
        const cost = estimate(item, scenario.unit)
        return <div key={item.id}>{itemKey(item, prefix)} {item.title}
          <small>Score {item.value??"missing"}/100, {cost === undefined ? 'estimate needed' : formatEffort(cost, scenario.unit)}</small>
        </div>
      })}
      {!stats.missing.length && fits && <div className="guide-example">
        <strong>One option within capacity</strong>
        <p>Adding {itemKey(fits, prefix)} ({fits.title}) would use {formatEffort(estimate(fits, scenario.unit)!, scenario.unit)} and raise the share to {valueShare(stats.value + (fits.value??0), total)}.</p>
      </div>}
    </> : <p>All backlog items are in scope.</p>}
  </>
}

function Calculations({ items, scenario, prefix }: Plan) {
  const selected = scopedItems(items, scenario)
  const total = backlogValue(items)
  const unscored = items.filter(item=>item.value===undefined).length
  const stats = summarize(items, scenario)
  const { unit, missing, capacity, effort } = stats
  const {excluded}=scopeChecks(items,scenario.scope)
  const amounts = selected.filter(i=>!excluded.has(i.id)).map(item => estimate(item, unit)).filter(amount => amount !== undefined)
  const sum = (numbers: number[]) => numbers.length > 50 ? numbers.length+' scores or estimates added = ' : numbers.length > 1 ? numbers.join(' + ') + ' = ' : ''
  return <>
    <p><strong>{scenario.name}</strong><br/>{stats.count} of {items.length} items selected</p>
    <p>Only checked items count, including those hidden by search or filters. Priority helps you choose work and has no weight in these formulas.</p>
    {unit !== 'points' && <p>Each man-day equals {hoursPerDay} man-hours. Time estimates are independent of story points.</p>}
    {missing.length > 0 && <p className="unit-note">Partial estimate. Add {units[unit].toLowerCase()} for {missing.map(item => itemKey(item, prefix)).join(', ')} to see final capacity usage.</p>}
    <dl className="guide-math">
      <dt>{missing.length ? 'Known' : 'Total'} effort = sum of {units[unit].toLowerCase()} for selected items</dt>
      <dd>{!!excluded.size&&<p>Selected children replace {excluded.size} parent estimate(s). Only selected descendants contribute effort. Review any remaining work separately.</p>}{sum(amounts)}<strong>{formatEffort(effort, unit)}</strong></dd>
      {!missing.length && <>
        <dt>Capacity used (%) = total effort ÷ team capacity × 100</dt>
        <dd>{effort} ÷ {capacity} × 100 → <strong>{formatUsage(stats.percent)}</strong></dd>
        <dt>Remaining capacity = team capacity − total effort</dt>
        <dd>{capacity} − {effort} = {formatEffort(stats.remaining, unit)}<br/><strong>{capacityStatus(stats)}</strong></dd>
      </>}
      <dt>Business value = sum of known scores for selected items</dt>
      <dd>{total ? <>{sum(selected.flatMap(item => item.value===undefined?[]:[item.value]))}<strong>{stats.value} {stats.value === 1 ? 'point' : 'points'}</strong></> : 'No scores yet.'}
        {!!unscored && <p>Backlog items without scores are excluded ({unscored}).</p>}</dd>
      {total > 0 && <><dt>Share of known backlog value = selected score ÷ total score × 100</dt>
        <dd>{stats.value} ÷ {total} × 100 → <strong>{valueShare(stats.value, total)}</strong></dd></>}
    </dl>
    <p>Zero remaining capacity means the plan fits exactly. A negative result triggers an overload warning. The bar stops at 100%, while the percentage shows the full load.</p>
    <p>Each item can score up to 100, so the total can exceed 100. The sum assumes separate benefits. Check for overlap before choosing a plan.</p>
    <p><strong>Compare scenarios</strong> shows differences from the active plan. Compare capacity percentages across units. Effort differences require the same unit and complete estimates.</p>
  </>
}

const titles = {
  scenarios: 'What do the release scenarios mean?',
  points: 'How do I estimate story points?',
  time: 'How do I estimate man-days and man-hours?',
  value: 'How do I score business value (1–100)?',
  coverage: 'How much backlog value does this plan include?',
  math: 'How are my totals calculated?',
}

export type Topic = keyof typeof titles

export function GuideSection({ topic, expanded, plan }: {
  topic: Topic; expanded?: boolean; plan?: Plan
}) {
  return <details className="guide-section" open={expanded}>
    <summary>{titles[topic]}</summary>
    <div className="guide-content">
      {topic === 'scenarios' && <Scenarios/>}
      {topic === 'points' && <Effort/>}
      {topic === 'time' && <Time/>}
      {topic === 'value' && <Value/>}
      {topic === 'coverage' && plan && <Coverage {...plan}/>}
      {topic === 'math' && plan && <Calculations {...plan}/>}
    </div>
  </details>
}

export function QuickGuide({ first, plan }: { first?: Topic; plan: Plan }) {
  const topics = Object.keys(titles) as Topic[]
  const ordered = first ? [first, ...topics.filter(topic => topic !== first)] : topics
  return <>
    {!first && <p className="mb-4">Check items to add them to your release. Choose a capacity unit and set team capacity in Scenario settings.</p>}
    {ordered.map(topic => <GuideSection key={topic} topic={topic} expanded={topic === first} plan={plan}/>)}
    <small className="mt-4">Plans stay in this browser on this site. Clearing site data removes your work.</small>
  </>
}

const workflow=[
  ['Overview','Choose a workspace','Select the workspace name at the top right to switch between My workspace and Demo workspace. Reset or delete demo data there. Only the current workspace is affected.'],
  ['Smart Import','Export from Jira','Filter issues by project. Export a CSV with issue key, ID, summary, estimates and any dependency fields.'],
  ['Smart Import','Choose a file','Drop a CSV or XLSX file. You can also paste a table or type items manually.'],
  ['Smart Import','Check field matches','Reuse the source identifier. If the columns match, go directly to preview.'],
  ['Smart Import','Resolve uncertain matches','Review flagged columns against the samples. Choose a destination, keep a custom field or ignore a column.'],
  ['Smart Import','Confirm the import','Check new and updated rows. Resolve duplicates and local edits before confirming. Save a template for next time.'],
  ['PriorityLab','Prioritize work','Pick a framework. Fill missing fields and check the formula. What-if changes stay temporary until applied.'],
  ['SpecProof','Review requirements','Find a feature, describe the user goal, verify examples and assess scenario coverage.'],
  ['PriorityLab','Send work to ScopeShift','Select ranked items, preview their effect on a scenario and confirm the additions.'],
  ['ScopeShift','Review the release','Check blockers, missing estimates and remaining capacity. Copy a scenario to explore another plan.']
] as const

export function WorkflowGuide({open}:{open:(screen:import('./schema').Screen)=>void}){
  return <ol className="workflow">{workflow.map(([screen,title,text],j)=><li key={title}>
    <div><strong>{j+1}. {title}</strong><p>{text}</p></div>
    <button className="guide-link" onClick={()=>open(screen)}>{screen}</button>
  </li>)}</ol>
}
