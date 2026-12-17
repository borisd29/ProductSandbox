import { useLayoutEffect, useRef, type ReactNode, type MouseEvent } from 'react'
import { X } from 'lucide-react'

function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
  return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom
}

export function Dialog({ title, children, close, wide = false }: {
  title: string; children: ReactNode; close: () => void; wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const startedOutside = useRef(false)
  useLayoutEffect(() => {
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={close}
    onPointerDown={event => { startedOutside.current = onBackdrop(event) }}
    onClick={event => {
      if (startedOutside.current && onBackdrop(event)) close()
      startedOutside.current = false
    }}
    className={wide ? 'wide' : ''}>
    <div className="dialog-heading">
      <h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X /></button>
    </div>{children}
  </dialog>
}

