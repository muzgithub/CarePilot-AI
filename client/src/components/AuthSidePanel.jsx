import Icon from './Icon'
import CarePilotLogo from './CarePilotLogo'
import { DEVELOPER_CREDIT } from '../lib/credits'
import { AUTH_HIGHLIGHTS } from '../data/siteAssets'

export default function AuthSidePanel({ subtitle = 'Hospital care platform' }) {
  return (
    <aside className="cp-auth-side">
      <div className="cp-auth-side-overlay">
        <div className="cp-auth-side-top">
          <CarePilotLogo to="/" size={44} subtitle={subtitle} />
          <p className="cp-public-kicker">CarePilot</p>
          <h2 className="cp-auth-side-title">Smart hospital operations</h2>
          <p className="cp-auth-side-lead">
            One portal for patients, doctors, pharmacy, and admin - from symptom intake to payment and follow-up.
          </p>
        </div>

        <ul className="cp-auth-side-list">
          {AUTH_HIGHLIGHTS.map((item) => (
            <li key={item.title}>
              <span className="cp-auth-side-list-icon" aria-hidden="true">
                <Icon name={item.icon} size={20} />
              </span>
              <div>
                <strong>{item.title}</strong>
                <span>{item.text}</span>
              </div>
            </li>
          ))}
        </ul>

        <div className="cp-auth-side-trust">
          <p>Trusted by demo clinics across India</p>
          <div className="cp-auth-side-trust-row">
            <span>OPD</span>
            <span>Pharmacy</span>
            <span>Billing</span>
            <span>AI routing</span>
          </div>
          <p className="cp-auth-developer">{DEVELOPER_CREDIT}</p>
        </div>
      </div>
    </aside>
  )
}
