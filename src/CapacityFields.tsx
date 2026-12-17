import { useState } from 'react'
import { capacityFor, formatEffort, hoursPerDay, inputLimits, timeInHours, units, type Scenario, type Unit } from './model'

export function CapacityFields({ scenario }: { scenario: Scenario }) {
  const [unit, setUnit] = useState(scenario.unit)
  const [draft, setDraft] = useState({
    points: String(scenario.pointCapacity),
    hours: String(scenario.hourCapacity),
    days: String(capacityFor(scenario, 'days')),
  })

  function changeCapacity(value: string) {
    if (unit === 'points') {
      setDraft({ ...draft, points: value })
      return
    }
    const hours = timeInHours(Number(value), unit)
    setDraft({ ...draft, hours: value && String(hours), days: value && String(hours / hoursPerDay), [unit]: value })
  }

  return <>
    <fieldset>
      <legend>Capacity unit</legend>
      <div className="unit-picker">
        {(Object.keys(units) as Unit[]).map(option =>
          <label key={option}>
            <input type="radio" name="unit" value={option} checked={unit === option}
              onChange={() => setUnit(option)}/>
            <span>{units[option]}</span>
          </label>
        )}
      </div>
    </fieldset>
    <div>
      <label>Team capacity ({units[unit].toLowerCase()})
        <input autoComplete="off" required type="number" {...inputLimits(unit, true)} name="capacity" aria-describedby="capacity-help"
          value={draft[unit]} onChange={event => changeCapacity(event.target.value)}/>
      </label>
      <small id="capacity-help" className="mt-2">
        {unit === 'points' ? 'Use the story points your team typically finishes in a similar period. Two sprints at 20 story points each give you 40 story points.' :
          <>One man-day equals {hoursPerDay} man-hours. {Number(draft[unit]) > 0 &&
            <strong>Equivalent capacity is {unit === 'days' ? formatEffort(Number(draft.hours), 'hours') : formatEffort(Number(draft.days), 'days')}.</strong>}
            {' '}Allow for time off and support work.</>}
      </small>
    </div>
    <p className="unit-note">ScopeShift never converts story points to time. Demo items have separate time estimates. Only days and hours convert, at {hoursPerDay} hours per day.</p>
  </>
}
