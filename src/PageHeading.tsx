import type {ReactNode} from 'react'
import {Upload} from 'lucide-react'
import type {Props, Screen} from './schema'

export function PageHeading({title, description, children}: {
  title: Screen
  description: string
  children?: ReactNode
}) {
  return <div className="page-heading">
    <h1>{title}</h1>
    <p>{description}</p>
    {children && <div className="page-actions">{children}</div>}
  </div>
}

export function ImportButton({go, primary=false}: Pick<Props, 'go'> & {primary?: boolean}) {
  return <button className={primary ? 'primary' : undefined} onClick={()=>go('Smart Import')}>
    <Upload/>Import Backlog
  </button>
}
