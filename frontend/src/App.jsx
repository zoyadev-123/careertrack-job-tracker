import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import './App.css'

/* ------------------------------------------------------------------ */
/* Constants                                                          */
/* ------------------------------------------------------------------ */

const API_URL = '/api/applications'
const THEME_KEY = 'careertrack-theme'
const STATUSES = ['Applied', 'Interview', 'Offered', 'Rejected']
const CHART_WEEKS = 12
const DAY_MS = 86_400_000

const SORT_OPTIONS = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  company: 'Company A to Z',
}

/* ------------------------------------------------------------------ */
/* API                                                                */
/* ------------------------------------------------------------------ */

class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function readServerMessage(body) {
  const candidate = body?.error?.message ?? body?.error ?? body?.message
  return typeof candidate === 'string' && candidate.trim() ? candidate : null
}

async function request(path, { body, ...options } = {}) {
  let response
  let text

  try {
    response = await fetch(path, {
      ...options,
      headers: {
        Accept: 'application/json',
        'X-CareerTrack-Request': '1',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    text = await response.text()
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError(
      'The server can’t be reached. Check that the backend is running, then try again.',
    )
  }

  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // Not JSON. The status code below decides what to report.
  }

  if (!response.ok) {
    if (response.status === 401) {
  window.dispatchEvent(
    new Event('careertrack:session-expired')
  )
}
    const fallback =
      response.status >= 500
        ? `The server couldn’t complete the request (error ${response.status}). Check that the backend is running, then try again.`
        : `The request was rejected (error ${response.status}).`
    throw new ApiError(readServerMessage(data) ?? fallback, response.status)
  }

  return data
}

const api = {
  async list(signal) {
    const data = await request(API_URL, { signal })
    const rows = [data, data?.applications, data?.data].find(Array.isArray)
    if (!rows) {
      throw new ApiError(
        'The server sent an unexpected response. Check the Vite proxy settings for /api.',
      )
    }
    return rows
  },
  create: (application) =>
    request(API_URL, { method: 'POST', body: application }),
    update: (id, application) =>
    request(`${API_URL}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: application,
    }),
  updateStatus: (id, status) =>
    request(`${API_URL}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { status },
    }),
  remove: (id) =>
    request(`${API_URL}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Reads YYYY-MM-DD as a local date, so it never shifts by a time zone. */
function parseDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '')
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(year, month - 1, day)
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function toDateInput(date) {
  const pad = (number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function daysSince(value) {
  const date = parseDate(value)
  return date ? Math.round((startOfToday() - date) / DAY_MS) : null
}

const longDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const shortDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
})

function formatDate(value) {
  const date = parseDate(value)
  return date ? longDate.format(date) : 'No date'
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

function formatAge(value) {
  const days = daysSince(value)
  if (days === null) return ''
  if (days < 0) return 'Upcoming'
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

/** Returns a normalised link, or null for anything that is not HTTP(S). */
function safeUrl(value) {
  const text = String(value ?? '').trim()
  if (!/^https?:\/\//i.test(text)) return null
  try {
    const url = new URL(text)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

function statusClass(status) {
  return STATUSES.includes(status) ? status.toLowerCase() : 'unknown'
}

function compareNewest(a, b) {
  return (
    String(b.applied_date ?? '').localeCompare(String(a.applied_date ?? '')) ||
    Number(b.id) - Number(a.id)
  )
}

function countByStatus(applications) {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]))
  for (const { status } of applications) {
    if (status in counts) counts[status] += 1
  }
  return counts
}

function buildWeeks(applications) {
  const today = startOfToday()
  const daysFromMonday = (today.getDay() + 6) % 7
  const weeks = Array.from({ length: CHART_WEEKS }, (_, index) => {
    const offset = (CHART_WEEKS - 1 - index) * 7
    const start = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - daysFromMonday - offset,
    )
    return { start, items: [] }
  })

  const firstDay = weeks[0].start
  for (const application of applications) {
    const date = parseDate(application.applied_date)
    if (!date) continue
    const index = Math.floor(Math.round((date - firstDay) / DAY_MS) / 7)
    weeks[index]?.items.push(application)
  }

  for (const week of weeks) {
    week.items.sort(
      (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status),
    )
  }
  return weeks
}

function validateForm(values) {
  const errors = {}

  if (!values.company.trim()) errors.company = 'Enter the company name.'
  if (!values.position.trim()) errors.position = 'Enter the position title.'
  if (!STATUSES.includes(values.status)) errors.status = 'Choose a status.'

  const appliedDate = parseDate(values.applied_date)
  if (!appliedDate) {
    errors.applied_date = 'Enter the date you applied.'
  } else if (appliedDate > startOfToday()) {
    errors.applied_date = 'The date can’t be in the future.'
  }

  if (values.job_url.trim() && !safeUrl(values.job_url)) {
    errors.job_url = 'Enter a full link that starts with http:// or https://.'
  }

  return errors
}

/* ------------------------------------------------------------------ */
/* Theme                                                              */
/* ------------------------------------------------------------------ */

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Storage can be blocked. Fall back to the system setting.
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function useTheme() {
  const [theme, setTheme] = useState(getInitialTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // The choice still applies until the page is closed.
    }
  }, [theme])

  return [theme, toggleTheme]
}

/* ------------------------------------------------------------------ */
/* Navigation: #overview and #applications                            */
/* ------------------------------------------------------------------ */

function readView() {
  return window.location.hash === '#applications' ? 'applications' : 'overview'
}

function useView() {
  const [view, setView] = useState(readView)

  useEffect(() => {
    const handleChange = () => {
      setView(readView())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', handleChange)
    return () => window.removeEventListener('hashchange', handleChange)
  }, [])

  return view
}

function focusHeading() {
  requestAnimationFrame(() => document.getElementById('page-title')?.focus())
}

/* ------------------------------------------------------------------ */
/* Toasts                                                             */
/* ------------------------------------------------------------------ */

function useToasts() {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(0)
  const timers = useRef(new Set())

  useEffect(() => {
    const active = timers.current
    return () => {
      active.forEach(clearTimeout)
      active.clear()
    }
  }, [])

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback(
    (message, tone = 'success') => {
      nextId.current += 1
      const id = nextId.current
      setToasts((current) => [...current.slice(-2), { id, message, tone }])
      const timer = setTimeout(
        () => {
          timers.current.delete(timer)
          dismiss(id)
        },
        tone === 'error' ? 10_000 : 5_000,
      )
      timers.current.add(timer)
    },
    [dismiss],
  )

  return { toasts, notify, dismiss }
}

function Toasts({ toasts, onDismiss }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map(({ id, message, tone }) => (
        <div
          key={id}
          className={`toast toast-${tone}`}
          role={tone === 'error' ? 'alert' : undefined}
        >
          <Icon name={tone === 'error' ? 'alert' : 'check'} />
          <p>{message}</p>
          <button
            type="button"
            className="icon-button"
            aria-label="Dismiss message"
            onClick={() => onDismiss(id)}
          >
            <Icon name="close" />
          </button>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Icons                                                              */
/* ------------------------------------------------------------------ */

const ICON_PATHS = {
  overview: 'M4 20V11M10 20V4M16 20v-7M21 20H3',
  applications: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M9 9h6M9 13h2',
  chevron: 'm6 9 6 6 6-6',
  alert: 'M12 8v5M12 16.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  Applied: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
  Interview: 'M4 5h16v11h-9l-5 4v-4H4z',
  Offered: 'm5 12.5 4.5 4.5L19 7.5',
  Rejected: 'M6 6l12 12M18 6 6 18',
}

function Icon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name] ?? ICON_PATHS.alert} />
    </svg>
  )
}

function BrandMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
      <rect x="1" y="19" width="8" height="9" rx="2" fill="#5c9ded" />
      <rect x="11" y="11" width="8" height="17" rx="2" fill="#e5a72a" />
      <rect x="21" y="2" width="8" height="26" rx="2" fill="#35c4a8" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Dialogs                                                            */
/* ------------------------------------------------------------------ */

/** Native modal dialog: the browser handles focus trapping and Escape. */
function Dialog({ className = '', labelledBy, describedBy, busy, onClose, children }) {
  const ref = useRef(null)

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])

  function handleNativeClose() {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    if (busy) dialog.showModal()
    else onClose()
  }

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClose={handleNativeClose}
    >
      {children}
    </dialog>
  )
}

function Field({ id, label, optional, error, hint, className = '', children }) {
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>
        {label}
        {optional && <span className="field-optional"> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p className="field-error" id={`${id}-message`}>
          <Icon name="alert" size={16} />
          {error}
        </p>
      ) : (
        hint && (
          <p className="field-hint" id={`${id}-message`}>
            {hint}
          </p>
        )
      )}
    </div>
  )
}

function ApplicationForm({ onSubmit, onClose, application }) {
  const [today] = useState(() => toDateInput(new Date()))
   const [values, setValues] = useState(() => ({
    company: application?.company ?? '',
    position: application?.position ?? '',
    status: application?.status ?? 'Applied',
    applied_date: application?.applied_date ?? today,
    job_url: application?.job_url ?? '',
    notes: application?.notes ?? '',
  }))
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const formRef = useRef(null)

  function handleChange({ target: { name, value } }) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return

    const nextErrors = validateForm(values)
    setErrors(nextErrors)
    setServerError('')

    const [firstInvalid] = Object.keys(nextErrors)
    if (firstInvalid) {
      formRef.current.elements[firstInvalid].focus()
      return
    }

    setSaving(true)
    try {
      await onSubmit({
        company: values.company.trim(),
        position: values.position.trim(),
        status: values.status,
        applied_date: values.applied_date,
        job_url: safeUrl(values.job_url) ?? '',
        notes: values.notes.trim(),
      })
    } catch (error) {
      setServerError(error.message)
      setSaving(false)
    }
  }

  const fieldProps = (name, { hint = false } = {}) => ({
    id: `application-${name}`,
    name,
    value: values[name],
    onChange: handleChange,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby':
      errors[name] || hint ? `application-${name}-message` : undefined,
  })

  return (
    <Dialog
      className="drawer"
      labelledBy="form-title"
      busy={saving}
      onClose={onClose}
    >
      <form ref={formRef} className="drawer-form" noValidate onSubmit={handleSubmit}>
        <header className="drawer-header">
          <h2 id="form-title">
  {application ? 'Edit application' : 'Add application'}
</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close form"
            disabled={saving}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="drawer-body">
          <Field id="application-company" label="Company" error={errors.company}>
            <input
              {...fieldProps('company')}
              type="text"
              maxLength={120}
              autoComplete="off"
              required
              autoFocus
            />
          </Field>

          <Field id="application-position" label="Position" error={errors.position}>
            <input
              {...fieldProps('position')}
              type="text"
              maxLength={120}
              autoComplete="off"
              required
            />
          </Field>

          <div className="field-pair">
            <Field id="application-status" label="Status" error={errors.status}>
              <select {...fieldProps('status')} required>
                {STATUSES.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </Field>

            <Field
              id="application-applied_date"
              label="Date applied"
              error={errors.applied_date}
            >
              <input
                {...fieldProps('applied_date')}
                type="date"
                max={today}
                required
              />
            </Field>
          </div>

          <Field
            id="application-job_url"
            label="Job link"
            optional
            hint="Starts with http:// or https://"
            error={errors.job_url}
          >
            <input
              {...fieldProps('job_url', { hint: true })}
              type="url"
              inputMode="url"
              maxLength={2000}
              autoComplete="off"
            />
          </Field>

          <Field
            id="application-notes"
            label="Notes"
            optional
            hint="Contacts, salary range, or anything to prepare"
          >
            <textarea
              {...fieldProps('notes', { hint: true })}
              rows={5}
              maxLength={5000}
            />
          </Field>
        </div>

        <footer className="drawer-footer">
          {serverError && (
            <p className="form-alert" role="alert">
              <Icon name="alert" />
              <span>The application wasn’t saved. {serverError}</span>
            </p>
          )}
          <div className="button-row">
            <button
              type="button"
              className="button button-secondary"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </button>
            <button type="submit" className="button button-primary" disabled={saving}>
              {saving && <span className="spinner" aria-hidden="true" />}
              {saving
  ? 'Saving...'
  : application
    ? 'Save changes'
    : 'Add application'}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  )
}

function DeleteDialog({ application, onConfirm, onClose }) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    setDeleting(true)
    setError('')
    try {
      await onConfirm(application)
    } catch (deleteError) {
      setError(deleteError.message)
      setDeleting(false)
    }
  }

  return (
    <Dialog
      className="confirm"
      labelledBy="delete-title"
      describedBy="delete-description"
      busy={deleting}
      onClose={onClose}
    >
      <h2 id="delete-title">Delete this application?</h2>
      <p id="delete-description">
        <strong>{application.position}</strong> at{' '}
        <strong>{application.company}</strong> and its notes will be permanently
        deleted.
      </p>
      {error && (
        <p className="form-alert" role="alert">
          <Icon name="alert" />
          <span>It wasn’t deleted. {error}</span>
        </p>
      )}
      <div className="button-row">
        <button
          type="button"
          className="button button-secondary"
          disabled={deleting}
          onClick={onClose}
          autoFocus
        >
          Keep it
        </button>
        <button
          type="button"
          className="button button-danger"
          disabled={deleting}
          onClick={handleDelete}
        >
          {deleting && <span className="spinner" aria-hidden="true" />}
          {deleting ? 'Deleting…' : 'Delete application'}
        </button>
      </div>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Application list                                                   */
/* ------------------------------------------------------------------ */

function StatusSelect({ application, pending, onChange }) {
  const { status, position, company } = application
  const options = STATUSES.includes(status) ? STATUSES : [status, ...STATUSES]

  return (
    <span
      className={`status-select status-${statusClass(status)}`}
      aria-busy={pending}
    >
      {pending ? (
        <span className="spinner" aria-hidden="true" />
      ) : (
        <Icon name={status} size={16} />
      )}
      <select
        value={status ?? ''}
        aria-label={`Status for ${position} at ${company}`}
        aria-disabled={pending}
        onChange={(event) => {
          if (!pending) onChange(application, event.target.value)
        }}
      >
        {options.map((option) => (
          <option key={option ?? 'none'} value={option ?? ''}>
            {option || 'No status'}
          </option>
        ))}
      </select>
      <Icon name="chevron" size={16} />
    </span>
  )
}

function ApplicationRow({ application, pending, onStatusChange, onDelete, onEdit }) {
  const [notesOpen, setNotesOpen] = useState(false)
  const notesId = useId()
  const { company, position, applied_date: appliedDate, notes } = application
  const jobUrl = safeUrl(application.job_url)
  const name = `${position} at ${company}`

  return (
    <li className="application">
      <div className="application-row">
        <div className="application-title">
          <span className="monogram" aria-hidden="true">
            {String(company ?? '').trim().charAt(0).toUpperCase() || '?'}
          </span>
          <div>
            <h3>{position}</h3>
            <p>{company}</p>
            <button
  type="button"
  className="text-button"
  disabled={pending}
  onClick={() => onEdit(application)}
>
  Edit details
</button>
          </div>
        </div>

        <div className="application-date">
          <span>{formatDate(appliedDate)}</span>
          <span className="application-age">{formatAge(appliedDate)}</span>
        </div>

        <StatusSelect
          application={application}
          pending={pending}
          onChange={onStatusChange}
        />

        <div className="application-actions">
          {jobUrl && (
            <a
              className="icon-button"
              href={jobUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open job link for ${name} in a new tab`}
              title="Open job link"
            >
              <Icon name="external" />
            </a>
          )}
          {notes && (
            <button
              type="button"
              className="icon-button"
              aria-label={`Notes for ${name}`}
              aria-expanded={notesOpen}
              aria-controls={notesId}
              title={notesOpen ? 'Hide notes' : 'Show notes'}
              onClick={() => setNotesOpen((open) => !open)}
            >
              <Icon name="note" />
            </button>
          )}
          <button
            type="button"
            className="icon-button icon-button-danger"
            aria-label={`Delete ${name}`}
            title="Delete"
            onClick={() => onDelete(application)}
          >
            <Icon name="trash" />
          </button>
        </div>
      </div>

      {notes && (
        <p className="application-notes" id={notesId} hidden={!notesOpen}>
          {notes}
        </p>
      )}
    </li>
  )
}

function ApplicationList({ applications, pendingIds, onStatusChange, onDelete, onEdit }) {
  return (
    <div className="application-list">
      <div className="application-columns" aria-hidden="true">
        <span>Position</span>
        <span>Applied on</span>
        <span>Status</span>
        <span>Actions</span>
      </div>
      <ul>
        {applications.map((application) => (
          <ApplicationRow
            key={application.id}
            application={application}
            pending={pendingIds.has(application.id)}
            onStatusChange={onStatusChange}
            onDelete={onDelete}
            onEdit={onEdit}
          />
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Overview                                                           */
/* ------------------------------------------------------------------ */

function StatCards({ counts, total, onSelect }) {
  const share = (count) => (total ? Math.round((count / total) * 100) : 0)

  return (
    <ul className="stats" aria-label="Application totals">
      <li className="stat-total">
        <button type="button" onClick={() => onSelect('All')}>
          <span className="stat-label">
            <Icon name="applications" />
            All applications
          </span>
          <span className="stat-value">{total}</span>
          <span className="stat-note">
            {share(total - counts.Applied)}% have moved past applied
          </span>
        </button>
      </li>
      {STATUSES.map((status) => (
        <li key={status} className={`status-${statusClass(status)}`}>
          <button type="button" onClick={() => onSelect(status)}>
            <span className="stat-label">
              <Icon name={status} />
              {status}
            </span>
            <span className="stat-value">{counts[status]}</span>
            <span className="stat-note">{share(counts[status])}% of total</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function describeWeek({ start, items }) {
  const counts = countByStatus(items)
  const parts = STATUSES.filter((status) => counts[status]).map(
    (status) => `${counts[status]} ${status.toLowerCase()}`,
  )
  return {
    title: `Week of ${shortDate.format(start)}`,
    detail: parts.length ? parts.join(', ') : 'No applications',
  }
}

/** One block per application, stacked by the week it was sent. */
function WeeklyChart({ applications }) {
  const [activeWeek, setActiveWeek] = useState(null)
  const weeks = useMemo(() => buildWeeks(applications), [applications])
  const shown = weeks.reduce((sum, week) => sum + week.items.length, 0)
  const hidden = applications.length - shown

  return (
    <section className="panel" aria-labelledby="weekly-title">
      <header className="panel-header">
        <div>
          <h2 id="weekly-title">Applications by week</h2>
          <p>
            Each block is one application from the last {CHART_WEEKS} weeks,
            coloured by its status now.
            {hidden > 0 && ` ${hidden} outside this period not shown.`}
          </p>
        </div>
      </header>

      <div
        className="chart"
        aria-hidden="true"
        onPointerLeave={() => setActiveWeek(null)}
      >
        {weeks.map((week, index) => {
          const { title, detail } = describeWeek(week)
          return (
            <div
              key={week.start.getTime()}
              className="chart-week"
              data-active={activeWeek === index || undefined}
              onPointerEnter={() => setActiveWeek(index)}
              onPointerDown={() => setActiveWeek(index)}
            >
              <div className="chart-stack">
                {week.items.map((item) => (
                  <span
                    key={item.id}
                    className={`chart-block status-${statusClass(item.status)}`}
                  />
                ))}
                {week.items.length > 0 && (
                  <span className="chart-count">{week.items.length}</span>
                )}
              </div>
              <span className="chart-label">{shortDate.format(week.start)}</span>
              {activeWeek === index && (
                <span className="chart-tooltip">
                  <strong>{title}</strong>
                  {detail}
                </span>
              )}
            </div>
          )
        })}
      </div>

      <ul className="sr-only">
        {weeks.map((week) => {
          const { title, detail } = describeWeek(week)
          return (
            <li key={week.start.getTime()}>
              {title}: {detail}
            </li>
          )
        })}
      </ul>

      <ul className="legend" aria-hidden="true">
        {STATUSES.map((status) => (
          <li key={status} className={`status-${statusClass(status)}`}>
            {status}
          </li>
        ))}
      </ul>
    </section>
  )
}

function WaitingPanel({ waiting, onViewAll }) {
  return (
    <section className="panel" aria-labelledby="waiting-title">
      <header className="panel-header">
        <div>
          <h2 id="waiting-title">Waiting longest</h2>
          <p>Still at Applied. A follow-up may help.</p>
        </div>
      </header>

      {waiting.length === 0 ? (
        <p className="panel-empty">Nothing is waiting for a reply.</p>
      ) : (
        <>
          <ol className="waiting">
            {waiting.slice(0, 4).map((application) => {
              const days = daysSince(application.applied_date)
              return (
                <li key={application.id}>
                  <div>
                    <h3>{application.position}</h3>
                    <p>{application.company}</p>
                  </div>
                  <span className="waiting-days">
                    <strong>{days}</strong> {days === 1 ? 'day' : 'days'}
                  </span>
                </li>
              )
            })}
          </ol>
          <button type="button" className="text-button" onClick={onViewAll}>
            View all waiting ({waiting.length})
          </button>
        </>
      )}
    </section>
  )
}

function Overview({ applications, counts, listProps, onFilter, onAdd }) {
  const waiting = useMemo(
    () =>
      applications
        .filter(
          ({ status, applied_date: date }) =>
            status === 'Applied' && daysSince(date) >= 0 && parseDate(date),
        )
        .sort((a, b) => compareNewest(b, a)),
    [applications],
  )
  const recent = useMemo(
    () => [...applications].sort(compareNewest).slice(0, 5),
    [applications],
  )

  if (applications.length === 0) return <EmptyState onAdd={onAdd} />

  return (
    <>
      <StatCards
        counts={counts}
        total={applications.length}
        onSelect={(status) => onFilter(status)}
      />
      <div className="overview-grid">
        <WeeklyChart applications={applications} />
        <WaitingPanel
          waiting={waiting}
          onViewAll={() => onFilter('Applied', 'oldest')}
        />
      </div>
      <section aria-labelledby="recent-title">
        <header className="section-header">
          <h2 id="recent-title">Recent applications</h2>
          <button type="button" className="text-button" onClick={() => onFilter('All')}>
            View all
          </button>
        </header>
        <ApplicationList applications={recent} {...listProps} />
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Applications page                                                  */
/* ------------------------------------------------------------------ */

function Applications({
  applications,
  counts,
  filters,
  onFiltersChange,
  listProps,
  onAdd,
}) {
  const { search, status, sort } = filters

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    const matches = applications.filter((application) => {
      if (status !== 'All' && application.status !== status) return false
      if (!term) return true
      return [application.company, application.position, application.notes].some(
        (text) => String(text ?? '').toLowerCase().includes(term),
      )
    })

    return matches.sort((a, b) => {
      if (sort === 'oldest') return compareNewest(b, a)
      if (sort === 'company') {
        return (
          String(a.company).localeCompare(String(b.company)) ||
          compareNewest(a, b)
        )
      }
      return compareNewest(a, b)
    })
  }, [applications, search, status, sort])

  if (applications.length === 0) return <EmptyState onAdd={onAdd} />

  return (
    <>
      <div className="toolbar">
        <div className="search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search by company, position or notes"
            placeholder="Search company, position or notes"
            value={search}
            onChange={(event) => onFiltersChange({ search: event.target.value })}
          />
        </div>
        <label className="sort">
          <span>Sort</span>
          <select
            value={sort}
            onChange={(event) => onFiltersChange({ sort: event.target.value })}
          >
            {Object.entries(SORT_OPTIONS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="filters" role="group" aria-label="Filter by status">
          {['All', ...STATUSES].map((option) => (
            <button
              key={option}
              type="button"
              className={`filter status-${statusClass(option)}`}
              aria-pressed={status === option}
              onClick={() => onFiltersChange({ status: option })}
            >
              {option !== 'All' && <Icon name={option} size={16} />}
              {option}
              <span className="filter-count">
                {option === 'All' ? applications.length : counts[option]}
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="result-count" role="status">
        Showing {visible.length} of {plural(applications.length, 'application')}
      </p>

      {visible.length > 0 ? (
        <ApplicationList applications={visible} {...listProps} />
      ) : (
        <div className="state">
          <h2>No applications match</h2>
          <p>Try a different search or show every status.</p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => onFiltersChange({ search: '', status: 'All' })}
          >
            Clear filters
          </button>
        </div>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Page states                                                        */
/* ------------------------------------------------------------------ */

function EmptyState({ onAdd }) {
  return (
    <div className="state">
      <BrandMark />
      <h2>Track your first application</h2>
      <p>
        Add a job you’ve applied for. Your totals, weekly activity and
        follow-ups will build up from there.
      </p>
      <button type="button" className="button button-primary" onClick={onAdd}>
        <Icon name="plus" />
        Add application
      </button>
    </div>
  )
}

function ErrorState({ message, onRetry }) {
  return (
    <div className="state" role="alert">
      <span className="state-icon">
        <Icon name="alert" size={28} />
      </span>
      <h2>Your applications didn’t load</h2>
      <p>{message}</p>
      <button type="button" className="button button-primary" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}

function LoadingState({ view }) {
  return (
    <div className="loading">
      <p className="sr-only" role="status">
        Loading applications
      </p>
      <div aria-hidden="true">
        {view === 'overview' && (
          <>
            <div className="skeleton skeleton-stats" />
            <div className="overview-grid">
              <div className="skeleton skeleton-panel" />
              <div className="skeleton skeleton-panel" />
            </div>
          </>
        )}
        {view === 'applications' && <div className="skeleton skeleton-toolbar" />}
        <div className="skeleton skeleton-list" />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Layout                                                             */
/* ------------------------------------------------------------------ */

function NavLink({ to, icon, view, children }) {
  return (
    <a
      className="nav-link"
      href={`#${to}`}
      aria-current={view === to ? 'page' : undefined}
    >
      <Icon name={icon} size={20} />
      {children}
    </a>
  )
}

function ThemeButton({ theme, onToggle, compact = false }) {
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className={compact ? 'icon-button' : 'theme-button'}
      aria-label={`Switch to ${next} mode`}
      onClick={onToggle}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />
      {!compact && `${next === 'dark' ? 'Dark' : 'Light'} mode`}
    </button>
  )
}

function getSummary(total, counts) {
  if (total === 0) return 'No applications yet.'
  const parts = [`${counts.Applied} waiting for a reply`]
  if (counts.Interview) parts.push(`${counts.Interview} at interview`)
  if (counts.Offered) parts.push(plural(counts.Offered, 'offer'))
  const last = parts.pop()
  return `You have ${parts.length ? `${parts.join(', ')} and ` : ''}${last}.`
}

/* ------------------------------------------------------------------ */
/* App                                                                */
/* ------------------------------------------------------------------ */

export default function App({ user, onLogout }) {
  const [theme, toggleTheme] = useTheme()
  const view = useView()
  const { toasts, notify, dismiss } = useToasts()

  const [applications, setApplications] = useState([])
  const [loadState, setLoadState] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [pendingIds, setPendingIds] = useState(() => new Set())
  const [formOpen, setFormOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [filters, setFilters] = useState({
    search: '',
    status: 'All',
    sort: 'newest',
  })

  const ready = loadState === 'ready'
  const counts = useMemo(() => countByStatus(applications), [applications])
  const pageTitle = view === 'applications' ? 'Applications' : 'Overview'

  useEffect(() => {
    const controller = new AbortController()

    api
      .list(controller.signal)
      .then((rows) => {
        setApplications(rows)
        setLoadState('ready')
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setLoadError(error.message)
        setLoadState('error')
      })

    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    document.title = `${pageTitle} | CareerTrack`
  }, [pageTitle])

  const isFirstView = useRef(view)
  useEffect(() => {
    if (isFirstView.current === view) return
    isFirstView.current = view
    focusHeading()
  }, [view])

  function retryLoad() {
    setLoadState('loading')
    setAttempt((current) => current + 1)
  }

  const updateFilters = (changes) =>
    setFilters((current) => ({ ...current, ...changes }))

  function openFiltered(status, sort = 'newest') {
    setFilters({ search: '', status, sort })
    window.location.hash = 'applications'
  }

  async function handleCreate(values) {
    await api.create(values)
    setFormOpen(false)

    try {
      setApplications(await api.list())
      setLoadState('ready')
      notify(`Added ${values.position} at ${values.company}.`)
    } catch {
      notify(
        'The application was added, but the list couldn’t refresh. Reload the page to see it.',
        'error',
      )
    }
  }

  async function handleStatusChange(application, status) {
    const { id, status: previous } = application
    const setStatus = (value) =>
      setApplications((current) =>
        current.map((item) =>
          item.id === id ? { ...item, status: value } : item,
        ),
      )

    setStatus(status)
    setPendingIds((current) => new Set(current).add(id))

    try {
      await api.updateStatus(id, status)
      setStatus(status)
      notify(`Moved ${application.position} at ${application.company} to ${status}.`)
    } catch (error) {
      setStatus(previous)
      notify(`The status wasn’t changed. ${error.message}`, 'error')
    } finally {
      setPendingIds((current) => {
        const next = new Set(current)
        next.delete(id)
        return next
      })
    }
  }

  async function handleDelete({ id, position, company }) {
    try {
      await api.remove(id)
    } catch (error) {
      // A 404 means it is already gone, which is the outcome wanted here.
      if (error.status !== 404) throw error
    }
    setApplications((current) => current.filter((item) => item.id !== id))
    setDeleteTarget(null)
    notify(`Deleted ${position} at ${company}.`)
    focusHeading()
  }

    const openForm = () => {
    setEditTarget(null)
    setFormOpen(true)
  }

  function openEdit(application) {
    setEditTarget(application)
    setFormOpen(true)
  }

  async function handleEdit(values) {
    const updated = await api.update(editTarget.id, values)

    setApplications((current) =>
      current.map((item) =>
        item.id === editTarget.id ? updated : item
      )
    )

    setFormOpen(false)
    setEditTarget(null)
    notify('Application updated successfully.')
  }
  const listProps = {
    pendingIds,
    onStatusChange: handleStatusChange,
    onDelete: setDeleteTarget,
    onEdit: openEdit,
  }

  return (
    <div className="app">
      <button type="button" className="skip-link" onClick={focusHeading}>
        Skip to content
      </button>

      <aside className="sidebar">
        <a className="brand" href="#overview">
          <BrandMark />
          CareerTrack
        </a>
        <button
          type="button"
          className="button sidebar-add"
          disabled={!ready}
          onClick={openForm}
        >
          <Icon name="plus" />
          Add application
        </button>
        <nav aria-label="Main">
          <NavLink to="overview" icon="overview" view={view}>
            Overview
          </NavLink>
          <NavLink to="applications" icon="applications" view={view}>
            Applications
            {ready && <span className="nav-count">{applications.length}</span>}
          </NavLink>
        </nav>
        <ThemeButton theme={theme} onToggle={toggleTheme} />
      </aside>

      <header className="topbar">
        <a className="brand" href="#overview">
          <BrandMark />
          CareerTrack
        </a>
        <ThemeButton theme={theme} onToggle={toggleTheme} compact />
      </header>

      <main className="main">
        <header className="page-header">
          <div className="account-bar">
  <span>Welcome, {user.name}</span>

  <button
    type="button"
    className="button button-secondary"
    disabled={logoutBusy}
    onClick={async () => {
      setLogoutBusy(true)
      try {
        await onLogout()
      } catch (error) {
        notify(error.message, 'error')
      } finally {
        setLogoutBusy(false)
      }
    }}
  >
    {logoutBusy ? 'Logging out...' : 'Logout'}
  </button>
</div>
          <h1 id="page-title" tabIndex={-1}>
            {pageTitle}
          </h1>
          {ready && (
            <p>
              {view === 'overview'
                ? getSummary(applications.length, counts)
                : 'Update a status as soon as you hear back.'}
            </p>
          )}
        </header>

        {loadState === 'loading' && <LoadingState view={view} />}
        {loadState === 'error' && (
          <ErrorState message={loadError} onRetry={retryLoad} />
        )}
        {ready && view === 'overview' && (
          <Overview
            applications={applications}
            counts={counts}
            listProps={listProps}
            onFilter={openFiltered}
            onAdd={openForm}
          />
        )}
        {ready && view === 'applications' && (
          <Applications
            applications={applications}
            counts={counts}
            filters={filters}
            onFiltersChange={updateFilters}
            listProps={listProps}
            onAdd={openForm}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Main, mobile">
        <NavLink to="overview" icon="overview" view={view}>
          Overview
        </NavLink>
        <button
          type="button"
          className="bottom-add"
          disabled={!ready}
          onClick={openForm}
        >
          <Icon name="plus" size={22} />
          Add
        </button>
        <NavLink to="applications" icon="applications" view={view}>
          Applications
        </NavLink>
      </nav>

      {formOpen && (
  <ApplicationForm
    application={editTarget}
    onSubmit={editTarget ? handleEdit : handleCreate}
    onClose={() => {
      setFormOpen(false)
      setEditTarget(null)
    }}
  />
)}
      {deleteTarget && (
        <DeleteDialog
          application={deleteTarget}
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}