import Icon from './Icon'
import teamPhoto from '../assets/site/team.jpg'

const TONES = ['info', 'bad', 'warn', 'ok', 'accent', 'info']

export function DepartmentsVisual({ departments = [] }) {
  const list = departments.slice(0, 6)
  return (
    <div className="cp-vis cp-vis-scene cp-vis-depts" role="img" aria-label="Hospital facilities">
      <svg className="cp-vis-links" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true">
        <path d="M200 150L70 50M200 150L330 50M200 150L70 150M200 150L330 150M200 150L70 250M200 150L330 250" />
      </svg>
      <div className="cp-vis-hub">
        <span className="cp-vis-hub-ring" />
        <span className="cp-vis-hub-core">
          <Icon name="hospital" size={40} />
        </span>
      </div>
      {list.map((d, i) => (
        <div key={d.name} className={`cp-vis-node cp-vis-node-${i}`}>
          <span className={`cp-icon-tile is-${TONES[i]}`}>
            <Icon name={d.icon} size={18} />
          </span>
          <b>{d.name}</b>
        </div>
      ))}
    </div>
  )
}

export function DoctorsVisual({ stats = [] }) {
  const doctors = stats[1]
  const satisfaction = stats[3] || stats[2]
  return (
    <div className="cp-site-team">
      <div className="cp-site-frame">
        <img src={teamPhoto} alt="CarePilot medical team" loading="lazy" />
      </div>
      {doctors ? (
        <div className="cp-site-float cp-site-float-a" aria-hidden="true">
          <span className="cp-icon-tile is-info">
            <Icon name="stethoscope" size={18} />
          </span>
          <span>
            <strong>{doctors.value}</strong>
            <small>{doctors.label}</small>
          </span>
        </div>
      ) : null}
      {satisfaction ? (
        <div className="cp-site-float cp-site-float-b" aria-hidden="true">
          <span className="cp-icon-tile is-ok">
            <Icon name="check" size={18} />
          </span>
          <span>
            <strong>{satisfaction.value}</strong>
            <small>{satisfaction.label}</small>
          </span>
        </div>
      ) : null}
    </div>
  )
}
