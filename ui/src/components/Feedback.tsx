import type { ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { statuses, statusTones, type Run } from '../types'

export function Notice({ children, tone = 'danger' }: { children: ReactNode; tone?: 'danger' | 'warning' }) {
  return <div className={`notice ui-alert ui-alert--${tone}`} role="alert">
    <CircleAlert className="ui-alert__icon" size={15} /><div className="ui-alert__body">{children}</div>
  </div>
}

export function Status({ value }: { value: Run['status'] }) {
  return <span className={`run-status ui-badge ui-badge--${statusTones[value]}`} data-status={value}>
    <i className="ui-badge__dot" />{statuses[value]}
  </span>
}
