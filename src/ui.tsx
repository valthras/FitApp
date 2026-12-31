import {
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
  type PropsWithChildren,
} from 'react'
import { Icon, type IconName } from './Icon'
import { useApp } from './state'

type ButtonProps = ComponentProps<'button'> & { action: string; icon?: IconName }
export function Button({ action, icon, children, className = 'btn', ...props }: ButtonProps) {
  return (
    <button type="button" className={className} data-action={action} {...props}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  )
}
export function Small({ icon, label, ...props }: ButtonProps & { icon: IconName; label: string }) {
  return (
    <Button className="small-btn" aria-label={label} title={label} {...props}>
      <Icon name={icon} size={16} />
    </Button>
  )
}
export function Head({ title, desc, children }: PropsWithChildren<{ title: string; desc?: string }>) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {children}
    </div>
  )
}
export function Section({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {children}
    </div>
  )
}
export function Empty({ icon, title, children }: PropsWithChildren<{ icon: IconName; title: string }>) {
  return (
    <div className="empty">
      <span>
        <Icon name={icon} size={24} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  )
}
export function Track({ percent }: { percent: number }) {
  return (
    <span className="track">
      <i style={{ width: Math.min(100, Math.max(0, percent)) + '%' }} />
    </span>
  )
}
export function Field({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <label>
      {label}
      <input {...props} />
    </label>
  )
}
export function Select({ children, ...props }: ComponentProps<'select'>) {
  return (
    <span className="select-field">
      <select {...props}>{children}</select>
      <Icon name="down" size={15} />
    </span>
  )
}
export function Tab({ selected, ...props }: ButtonProps & { selected: boolean }) {
  return <Button className={'tab ' + (selected ? 'on' : '')} aria-pressed={selected} {...props} />
}
export function FormFoot({ children }: PropsWithChildren) {
  const { close } = useApp()
  return (
    <div className="form-foot">
      <Button action="close" onClick={close}>
        Cancel
      </Button>
      <button className="btn primary" type="submit">
        {children}
      </button>
    </div>
  )
}

export function Sheet({ title, children }: PropsWithChildren<{ title: string }>) {
  const { close, message } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const origin = useRef<number | null>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    node.scrollTop = 0
    return () => node.close()
  }, [title])
  function endDrag(apply: boolean) {
    if (origin.current === null) return
    const node = ref.current!
    const dismiss = apply && parseFloat(node.style.getPropertyValue('--sheet-offset')) > 72
    origin.current = null
    node.style.removeProperty('--sheet-offset')
    if (dismiss) close()
  }
  return (
    <dialog
      id="modal"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        const r = e.currentTarget.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          close()
      }}
    >
      <div
        className="sheet-grip"
        aria-hidden="true"
        onPointerDown={(e) => {
          origin.current = e.clientY
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (origin.current !== null)
            ref.current?.style.setProperty(
              '--sheet-offset',
              Math.max(0, e.clientY - origin.current) + 'px',
            )
        }}
        onPointerUp={() => endDrag(true)}
        onPointerCancel={() => endDrag(false)}
      >
        <i />
      </div>
      <div className="dialog-head">
        <h2>{title}</h2>
        <Small action="close" icon="close" label="Close dialog" onClick={close} />
      </div>
      <div className="dialog-body">
        {children}
        {message && (
          <p className="dialog-status" role="status">
            {message}
          </p>
        )}
      </div>
    </dialog>
  )
}

export function Confirm({
  title,
  children,
  action,
  label,
  onConfirm,
  onCancel,
  icon,
  danger = true,
  disabled = false,
}: {
  title: string
  children: ReactNode
  action: string
  label: string
  onConfirm: () => void
  onCancel?: () => void
  icon?: IconName
  danger?: boolean
  disabled?: boolean
}) {
  const { close } = useApp()
  return (
    <Sheet title={title}>
      {children}
      <div className="form-foot">
        <Button action="close" onClick={onCancel ?? close}>
          Cancel
        </Button>
        <Button
          action={action}
          className={'btn ' + (danger ? 'danger' : 'primary')}
          icon={icon}
          disabled={disabled}
          onClick={onConfirm}
        >
          {label}
        </Button>
      </div>
    </Sheet>
  )
}
