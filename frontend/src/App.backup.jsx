import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import './App.css'

const PAGE_SIZE = 20
const STATUS_OPTIONS = ['pending', 'confirmed', 'arrived', 'no_show', 'cancelled']
const MEAL_PERIODS = [
  {
    key: 'breakfast',
    title: 'Breakfast Guest',
    hours: '6:00 AM – 10:30 AM',
    start: 6 * 60,
    end: 10 * 60 + 30,
  },
  {
    key: 'lunch',
    title: 'Lunch Guest',
    hours: '11:00 AM – 5:00 PM',
    start: 11 * 60,
    end: 17 * 60,
  },
  {
    key: 'dinner',
    title: 'Dinner Guest',
    hours: '6:00 PM – 9:00 PM',
    start: 18 * 60,
    end: 21 * 60,
  },
]



function getMealPeriod(reservation) {
  const slotName = String(reservation.slot_name || '')
    .trim()
    .toLowerCase()

  // Classify using the saved database time-slot name.
  if (slotName.includes('breakfast')) return 'breakfast'
  if (slotName.includes('lunch')) return 'lunch'
  if (slotName.includes('dinner')) return 'dinner'

  // Fallback: classify using actual database time-slot hours.
  const toMinutes = (time) => {
    if (!time) return null

    const match = String(time).match(/^(\d{1,2}):(\d{2})/)
    if (!match) return null

    return Number(match[1]) * 60 + Number(match[2])
  }

  const start = toMinutes(reservation.start_time)
  const end = toMinutes(reservation.end_time)

  if (start === null || end === null || end <= start) {
    return 'outside'
  }

  const period = MEAL_PERIODS.find(
    (meal) => start >= meal.start && end <= meal.end
  )

  return period ? period.key : 'outside'
}




function todayString() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function formatDate(value) {
  if (!value) return '—'
  const [year, month, day] = String(value).slice(0, 10).split('-')
  return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(
    undefined,
    { month: 'short', day: 'numeric', year: 'numeric' },
  )
}

function formatTime(value) {
  if (!value) return '—'
  const [hourText, minuteText] = String(value).split(':')
  const hour = Number(hourText)
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const displayHour = hour % 12 || 12
  return `${displayHour}:${minuteText || '00'} ${suffix}`
}

function statusLabel(status) {
  return String(status || 'pending').replace('_', ' ')
}

function getErrorMessage(error) {
  return error?.message || 'Something went wrong. Please try again.'
}

// Reservations are required; time slots are optional so a role that cannot
// read them (or a temporary failure) never logs the user out.
async function fetchAll() {
  const reservations = await api.get('reservations.php')
  let slots = []
  try { slots = await api.get('time_slots.php') } catch { slots = [] }
  return [reservations, slots]
}

export default function App() {
  const [user, setUser] = useState(null)
  const [page, setPage] = useState('Dashboard')
  const [reservations, setReservations] = useState([])
  const [timeSlots, setTimeSlots] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('admin@mesalumina.com')
  const [password, setPassword] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('')
  const [slotForm, setSlotForm] = useState({ slot_name: '', start_time: '', end_time: '' })
  const [editingSlot, setEditingSlot] = useState(null)
  const [tables, setTables] = useState([])
  const [tableForm, setTableForm] = useState({ table_number: '', seat_count: '', status: 'available' })
  const [editingTable, setEditingTable] = useState(null)
  const [resPage, setResPage] = useState(1)
  const [bookingForm, setBookingForm] = useState({ reservation_date: '', time_slot_id: '', party_size: 2 })
  const [editingRes, setEditingRes] = useState(null)
  const [editForm, setEditForm] = useState({ reservation_date: '', slot_id: '', party_size: 2 })

  function selectDemoAccount(account) {
  setEmail(account.email)
  setPassword(account.password)
  setError('')
}

  const loadDashboard = useCallback(async () => {
    setError('')
    const [reservationData, slotData] = await fetchAll()
    setReservations(Array.isArray(reservationData) ? reservationData : [])
    setTimeSlots(Array.isArray(slotData) ? slotData : [])
  }, [])

  // The host-only time-slots endpoint also verifies whether a host session exists.
// Restore the actual logged-in user from the PHP session.
useEffect(() => {
  let active = true

  async function restoreSession() {
    try {
      const session = await api.get('me.php')

      if (!active) return

      const loggedInUser = session.user

      setUser(loggedInUser)
      setPage(
        loggedInUser.role === 'host_staff'
          ? 'Dashboard'
          : 'My Reservations'
      )

      const [reservationData, slotData] = await fetchAll()

      if (!active) return

      setReservations(Array.isArray(reservationData) ? reservationData : [])
      setTimeSlots(Array.isArray(slotData) ? slotData : [])

    } catch {
      if (active) setUser(null)
    } finally {
      if (active) setLoading(false)
    }
  }

  restoreSession()

  return () => {
    active = false
  }
}, [])

  const todayReservations = useMemo(
    () => reservations.filter((item) => String(item.reservation_date).slice(0, 10) === todayString()),
    [reservations],
  )
  const pendingCount = reservations.filter((item) => item.status === 'pending').length
  const confirmedCount = reservations.filter((item) => item.status === 'confirmed').length
  const totalGuestsToday = todayReservations.reduce((sum, item) => sum + Number(item.party_size || 0), 0)

  const filteredReservations = useMemo(() => {
    const term = search.trim().toLowerCase()
    return reservations.filter((item) => {
      const matchesSearch = !term || [
        item.diner_name, item.table_number, item.slot_name, item.id,
      ].some((value) => String(value ?? '').toLowerCase().includes(term))
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter
      const matchesDate = !dateFilter || String(item.reservation_date).slice(0, 10) === dateFilter
      return matchesSearch && matchesStatus && matchesDate
    })
  }, [reservations, search, statusFilter, dateFilter])

const isHost = user?.role === 'host_staff'
  // Diners only ever see their own bookings (the API should enforce this too).
  const myReservations = useMemo(
    () => (user?.id == null ? reservations : reservations.filter((r) => String(r.diner_id) === String(user.id))),
    [reservations, user],
  )

useEffect(() => { setResPage(1) }, [search, statusFilter, dateFilter])

  const totalPages = Math.max(1, Math.ceil(filteredReservations.length / PAGE_SIZE))
  const currentPage = Math.min(resPage, totalPages)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const pagedReservations = filteredReservations.slice(pageStart, pageStart + PAGE_SIZE)

  useEffect(() => {
    if (!isHost || page !== 'Tables') return
    let active = true
    api.get('tables.php')
      .then((data) => { if (active) setTables(Array.isArray(data) ? data : []) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [isHost, page])

async function handleLogin(event) {
  event.preventDefault()
  setError('')
  setNotice('')
  setBusy(true)

  try {
    const result = await api.post('login.php', {
      email: email.trim(),
      password,
    })

    const loggedInUser = result?.user

    if (!loggedInUser || !['host_staff', 'diner'].includes(loggedInUser.role)) {
      await api.post('logout.php', {})
      throw new Error('Invalid user account.')
    }

    setUser(loggedInUser)
    setPassword('')

    setPage(
      loggedInUser.role === 'host_staff'
        ? 'Dashboard'
        : 'My Reservations'
    )

    await loadDashboard()

  } catch (err) {
    setUser(null)
    setError(getErrorMessage(err))
  } finally {
    setBusy(false)
  }
}
  async function handleLogout() {
    setBusy(true)
    setError('')
    try {
      await api.post('logout.php', {})
    } catch (err) {
      // Clear the local view even if the server session has already expired.
      setError(`Logout request: ${getErrorMessage(err)}`)
    } finally {
      setUser(null)
      setReservations([])
      setTimeSlots([])
      setPage('Dashboard')
      setBusy(false)
    }
  }

  async function updateReservationStatus(reservation, status) {
    if (reservation.status === status) return
    setError('')
    setNotice('')
    try {
      await api.put(`reservations.php?id=${reservation.id}`, { status })
      setReservations((current) => current.map((item) =>
        item.id === reservation.id ? { ...item, status } : item,
      ))
      setNotice(`Reservation #${reservation.id} updated to ${statusLabel(status)}.`)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  async function deleteReservation(reservation) {
    if (!window.confirm(`Delete reservation #${reservation.id}? This cannot be undone.`)) return
    setError('')
    setNotice('')
    try {
      await api.del(`reservations.php?id=${reservation.id}`)
      setReservations((current) => current.filter((item) => item.id !== reservation.id))
      setNotice(`Reservation #${reservation.id} deleted.`)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  function startEditingReservation(item) {
    setEditingRes(item)
    setEditForm({
      reservation_date: String(item.reservation_date).slice(0, 10),
      slot_id: String(item.slot_id),
      party_size: item.party_size,
    })
    // Bring the edit form into view (it sits above the table).
    setTimeout(() => {
      document.getElementById('edit-booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
  }

  async function saveReservationEdit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const result = await api.put(`reservations.php?id=${editingRes.id}`, {
        reservation_date: editForm.reservation_date,
        slot_id: Number(editForm.slot_id),
        party_size: Number(editForm.party_size),
      })
      const updated = await api.get('reservations.php')
      setReservations(Array.isArray(updated) ? updated : [])
      setNotice(`Reservation #${editingRes.id} updated. Assigned table: ${result.assigned_table}.`)
      setEditingRes(null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

 
async function createReservation(event) {
  event.preventDefault()
  setError('')
  setNotice('')
  setBusy(true)

  try {
    await api.post('reservations.php', {
      reservation_date: bookingForm.reservation_date,
      slot_id: Number(bookingForm.time_slot_id),
      party_size: Number(bookingForm.party_size),
    })

    const updated = await api.get('reservations.php')
    setReservations(Array.isArray(updated) ? updated : [])

    setBookingForm({
      reservation_date: '',
      time_slot_id: '',
      party_size: 2
    })

    setNotice('Reservation booked. A table has been assigned for you.')

  } catch (err) {
    const message = getErrorMessage(err)

    if (message.toLowerCase().includes('already have a reservation')) {
      window.alert(
        'Reservation Already Exists!\n\n' +
        'You already booked a table for this date and time slot.\n\n' +
        'Please choose another time slot.'
      )
    } else {
      setError(message)
    }

  } finally {
    setBusy(false)
  }
}


  async function cancelMyReservation(reservation) {
    if (!window.confirm(`Cancel reservation #${reservation.id}?`)) return
    setError('')
    setNotice('')
    try {
      await api.put(`reservations.php?id=${reservation.id}`, { status: 'cancelled' })
      setReservations((current) => current.map((item) =>
        item.id === reservation.id ? { ...item, status: 'cancelled' } : item,
      ))
      setNotice(`Reservation #${reservation.id} cancelled.`)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  function resetTableForm() {
    setTableForm({ table_number: '', seat_count: '', status: 'available' })
    setEditingTable(null)
  }

  async function saveTable(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const payload = {
        table_number: tableForm.table_number.trim(),
        seat_count: Number(tableForm.seat_count),
        status: tableForm.status,
      }
      if (editingTable) {
        await api.put(`tables.php?id=${editingTable.id}`, payload)
        setNotice('Table updated.')
      } else {
        await api.post('tables.php', payload)
        setNotice('Table created.')
      }
      const updated = await api.get('tables.php')
      setTables(Array.isArray(updated) ? updated : [])
      resetTableForm()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  function startEditingTable(table) {
    setEditingTable(table)
    setTableForm({
      table_number: table.table_number || '',
      seat_count: String(table.seat_count ?? ''),
      status: table.status || 'available',
    })
  }

  async function deleteTable(table) {
    if (!window.confirm(`Delete table ${table.table_number}?`)) return
    setError('')
    setNotice('')
    try {
      await api.del(`tables.php?id=${table.id}`)
      setTables((current) => current.filter((item) => item.id !== table.id))
      if (editingTable?.id === table.id) resetTableForm()
      setNotice('Table deleted.')
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  function resetSlotForm() {
    setSlotForm({ slot_name: '', start_time: '', end_time: '' })
    setEditingSlot(null)
  }

  async function saveTimeSlot(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const payload = {
        slot_name: slotForm.slot_name.trim(),
        start_time: slotForm.start_time,
        end_time: slotForm.end_time,
      }
      if (editingSlot) {
        await api.put(`time_slots.php?id=${editingSlot.id}`, payload)
        setNotice('Time slot updated.')
      } else {
        await api.post('time_slots.php', payload)
        setNotice('Time slot created.')
      }
      const updated = await api.get('time_slots.php')
      setTimeSlots(Array.isArray(updated) ? updated : [])
      resetSlotForm()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  function startEditingSlot(slot) {
    setEditingSlot(slot)
    setSlotForm({
      slot_name: slot.slot_name || '',
      start_time: String(slot.start_time || '').slice(0, 5),
      end_time: String(slot.end_time || '').slice(0, 5),
    })
  }

  async function deleteTimeSlot(slot) {
    if (!window.confirm(`Delete the "${slot.slot_name}" time slot?`)) return
    setError('')
    setNotice('')
    try {
      await api.del(`time_slots.php?id=${slot.id}`)
      setTimeSlots((current) => current.filter((item) => item.id !== slot.id))
      if (editingSlot?.id === slot.id) resetSlotForm()
      setNotice('Time slot deleted.')
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  if (loading) {
    return <div className="app-loading"><div className="loading-mark">M</div><p>Preparing your dining room...</p></div>
  }

  if (!user) {
    return (
      <main className="login-screen">
        <section className="login-story">
          <div className="brand brand-light">
            <span className="brand-mark">M</span>
            <span><strong>MesaLumina</strong><small>RESTAURANT RESERVATIONS</small></span>
          </div>
          <div className="login-story-copy">
            <span className="eyebrow light-eyebrow">A warmer welcome starts here</span>
            <h1>Every table has<br /><em>a story.</em></h1>
            <p>Thoughtful dining, beautifully organized. Manage your reservations with clarity and care.</p>
          </div>
          <div className="story-footer">HOSPITALITY, MADE SIMPLE <span>✦</span></div>
        </section>
        <section className="login-panel">
          <form className="login-form" onSubmit={handleLogin}>
            <span className="eyebrow">RESERVATION PORTAL</span>
            <h2>Welcome back</h2>
            <p className="form-intro">Sign in to manage your restaurant reservations.</p>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <label htmlFor="email">Email address</label>
            <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@mesalumina.com" required />
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required />
            <button
  className="button button-primary login-submit"
  disabled={busy}
>
  {busy ? 'Signing in...' : 'Sign in'} <span>→</span>
</button>

<div className="demo-accounts">
  <div className="demo-heading">
    <div>
      <span className="eyebrow">QUICK ACCESS</span>
      <h3>Demo Accounts</h3>
    </div>
    <span className="demo-badge">3 ACCOUNTS</span>
  </div>

  <p className="demo-description">
    Select an account to automatically fill in the login details.
  </p>

  <div className="demo-list">
    {DEMO_ACCOUNTS.map((account) => (
      <button
        key={account.email}
        type="button"
        className="demo-account"
        onClick={() => selectDemoAccount(account)}
        disabled={busy}
      >
        <span className="demo-avatar">
          {account.label.charAt(0)}
        </span>

        <span className="demo-account-info">
          <strong>{account.label}</strong>
          <small>{account.email}</small>
          <small className="demo-role">{account.role}</small>
        </span>

        <span className="demo-select">Use →</span>
      </button>
    ))}
  </div>
</div>

<p className="login-footnote">
  Host staff and registered diners
</p>
          </form>
          <div className="login-bottom">© {new Date().getFullYear()} MesaLumina. Made for memorable moments.</div>
        </section>
      </main>
    )
  }

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="brand sidebar-brand">
          <span className="brand-mark">M</span>
          <span><strong>MesaLumina</strong><small>RESTAURANT</small></span>
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {(isHost
            ? [['Dashboard', '⌂'], ['Reservations', '▤'], ['Time Slots', '◷'], ['Tables', '▦']]
            : [['My Reservations', '▤']]
          ).map(([label, icon]) => (
            <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => { setPage(label); setError(''); setNotice('') }}>
              <span className="nav-icon">{icon}</span>{label}
              {label === 'Reservations' && <span className="nav-count">{reservations.length}</span>}
              
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note"><span className="note-spark">✦</span><strong>Hospitality first.</strong><p>A little organization makes every visit feel special.</p></div>
          <div className="profile">
            <div className="avatar">{(user.name || 'H').slice(0, 1).toUpperCase()}</div>
            <div className="profile-info"><strong>{user.name || (isHost ? 'Host Staff' : 'Diner')}</strong><span>{isHost ? 'Host staff' : 'Diner'}</span></div> 
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div>
            <div className="breadcrumb">MESA LUMINA <span>/</span> {page.toUpperCase()}</div>
            <h1>{page === 'Dashboard' ? 'Good day' : page}</h1>
          </div>
          <div className="topbar-right">
            <span className="today-label">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
            <div className="top-avatar">{(user.name || 'H').slice(0, 1).toUpperCase()}</div>
        
          </div>
          </header>

        {(error || notice) && (
          <div className={`alert ${error ? 'alert-error' : 'alert-success'}`} role="status">
            {error || notice}
            <button onClick={() => { setError(''); setNotice('') }} aria-label="Dismiss message">×</button>
          </div>
        )}

        {isHost && page === 'Dashboard' && (
          <section className="page-content">
            <div className="welcome-row">
              <div><span className="eyebrow">YOUR RESTAURANT AT A GLANCE</span><h2>Make room for something wonderful.</h2><p>Here’s what’s happening at MesaLumina today.</p></div>
              <button className="button button-primary" onClick={() => setPage('Reservations')}>View reservations <span>→</span></button>
            </div>
            <div className="stats-grid">
              <article className="stat-card stat-featured"><div className="stat-top"><span>Today's reservations</span><span className="stat-icon">▤</span></div><strong>{todayReservations.length}</strong><small>Bookings scheduled for today</small></article>
              <article className="stat-card"><div className="stat-top"><span>Guests today</span><span className="stat-icon">♧</span></div><strong>{totalGuestsToday}</strong><small>Total guests expected today</small></article>
              <article className="stat-card"><div className="stat-top"><span>Awaiting confirmation</span><span className="stat-icon">◷</span></div><strong>{pendingCount}</strong><small>Reservations marked pending</small></article>
              <article className="stat-card"><div className="stat-top"><span>Confirmed bookings</span><span className="stat-icon">✓</span></div><strong>{confirmedCount}</strong><small>Across all reservation dates</small></article>
            </div>
            <div className="content-grid">
              <section className="content-card recent-card">
                <div className="section-heading"><div><span className="eyebrow">THE LATEST</span><h3>Recent reservations</h3></div><button className="text-button" onClick={() => setPage('Reservations')}>See all <span>→</span></button></div>
                {reservations.length === 0 ? <div className="empty-state"><span>✦</span><strong>No reservations yet</strong><p>New diner bookings will appear here.</p></div> : (
                  <div className="recent-list">
                    {[...reservations].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 5).map((item) => (
                      <div className="recent-item" key={item.id}>
                        <div className="guest-avatar">{(item.diner_name || 'G').slice(0, 1).toUpperCase()}</div>
                        <div className="recent-guest"><strong>{item.diner_name || `Guest #${item.diner_id}`}</strong><span>{formatDate(item.reservation_date)} · {item.slot_name || 'Time slot'}</span></div>
                        <div className="recent-meta"><strong>{item.party_size} guests</strong><span className={`status status-${item.status}`}>{statusLabel(item.status)}</span></div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="content-card quick-card">
                <span className="eyebrow">QUICK ACCESS</span><h3>Keep service flowing.</h3><p>Jump into the tools you use most to keep every reservation on track.</p>
                <button className="quick-link" onClick={() => setPage('Reservations')}><span className="quick-icon">▤</span><span><strong>Manage reservations</strong><small>Review guests and booking status</small></span><b>→</b></button>
                <button className="quick-link" onClick={() => setPage('Time Slots')}><span className="quick-icon">◷</span><span><strong>Manage time slots</strong><small>Set your available dining times</small></span><b>→</b></button>
                <button className="quick-link" onClick={() => setPage('Tables')}><span className="quick-icon">▦</span><span><strong>Table overview</strong><small>Table management setup</small></span><b>→</b></button>
              </section>
            </div>
            <div className="dashboard-footer"><span>✦</span> A thoughtful experience begins long before the first course.</div>
          </section>
        )}

        {isHost && page === 'Reservations' && (
          <section className="page-content">
            <div className="page-intro"><div><span className="eyebrow">GUEST BOOKING MANAGEMENT</span><h2>Reservations</h2><p>Review bookings and keep every guest experience on schedule.</p></div><div className="intro-count"><strong>{reservations.length}</strong><span>total bookings</span></div></div>
            {editingRes && (
              <section id="edit-booking" className="content-card slot-form-card">
                <span className="eyebrow">EDIT BOOKING</span>
                <h3>Edit reservation #{editingRes.id}</h3>
                <p className="card-description">The table is re-assigned automatically and may change. If nothing is free, the original booking is kept.</p>
                <form onSubmit={saveReservationEdit} className="slot-form">
                  <label htmlFor="edit-date">Date</label>
                  <input id="edit-date" type="date" min={todayString()} value={editForm.reservation_date} onChange={(e) => setEditForm({ ...editForm, reservation_date: e.target.value })} required />
                  <label htmlFor="edit-slot">Time slot</label>
                  <select id="edit-slot" value={editForm.slot_id} onChange={(e) => setEditForm({ ...editForm, slot_id: e.target.value })} required>
                    {timeSlots.map((slot) => <option key={slot.id} value={slot.id}>{slot.slot_name} · {formatTime(slot.start_time)} – {formatTime(slot.end_time)}</option>)}
                  </select>
                  <label htmlFor="edit-party">Party size</label>
                  <input id="edit-party" type="number" min="1" max="20" value={editForm.party_size} onChange={(e) => setEditForm({ ...editForm, party_size: e.target.value })} required />
                  <button className="button button-primary full-button" disabled={busy}>Save changes <span>→</span></button>
                  <button type="button" className="button button-soft full-button" onClick={() => setEditingRes(null)}>Cancel</button>
                </form>
              </section>
            )}
            <section className="content-card table-card">
              <div className="filters">
                <div className="search-box"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search guest, table, slot or ID..." /></div>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status"><option value="all">All statuses</option>{STATUS_OPTIONS.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select>
                <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} aria-label="Filter by reservation date" />
                <button className="button button-soft" onClick={() => { setSearch(''); setStatusFilter('all'); setDateFilter('') }}>Reset</button>
              </div>
              <div className="table-scroll">
              
<div className="meal-sections">
  {MEAL_PERIODS.map((meal) => {
    const mealReservations = pagedReservations.filter(
      (item) => getMealPeriod(item) === meal.key
    )

    return (
      <section className="meal-section" key={meal.key}>
        <div className="meal-section-header">
          <div>
            <h3>{meal.title}</h3>
            <p>{meal.hours}</p>
          </div>
          <span className="meal-count">{mealReservations.length}</span>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>GUEST</th>
                <th>DATE</th>
                <th>TIME</th>
                <th>TABLE</th>
                <th>PARTY</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {mealReservations.map((item) => {
                const isFinal = ['cancelled', 'arrived', 'no_show'].includes(item.status)

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="table-guest">
                        <span className="guest-avatar">
                          {(item.diner_name || 'G').slice(0, 1).toUpperCase()}
                        </span>
                        <span>
                          <strong>{item.diner_name || `Guest #${item.diner_id}`}</strong>
                          <small>Reservation #{item.id}</small>
                        </span>
                      </div>
                    </td>

                    <td><strong>{formatDate(item.reservation_date)}</strong></td>
                    <td><strong>{item.slot_name || '—'}</strong></td>
                    <td><span className="table-number">{item.table_number || '—'}</span></td>
                    <td>{item.party_size} <span className="muted">guests</span></td>
                    <td>
                      <span className={`status status-${item.status}`}>
                        {statusLabel(item.status)}
                      </span>
                    </td>

                    <td>
                      <div className="row-actions">
                        <select
                          className="status-select"
                          value={item.status}
                          disabled={isFinal}
                          onChange={(e) => updateReservationStatus(item, e.target.value)}
                          aria-label={`Update reservation ${item.id} status`}
                        >
                          {STATUS_OPTIONS.map((status) => (
                            <option key={status} value={status}>
                              {statusLabel(status)}
                            </option>
                          ))}
                        </select>

                        <button
                          className="icon-action"
                          title="Edit reservation"
                          disabled={isFinal}
                          onClick={() => startEditingReservation(item)}
                        >
                          ✎
                        </button>

                        <button
                          className="icon-action danger-action"
                          title="Delete reservation"
                          onClick={() => deleteReservation(item)}
                        >
                          ×
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}

              {mealReservations.length === 0 && (
                <tr>
                  <td colSpan="7">
                    <div className="empty-state compact">
                      <strong>No {meal.key} reservations</strong>
                      <p>Reservations for this meal period will appear here.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    )
  })}

  {pagedReservations.some((item) => getMealPeriod(item) === 'outside') && (
    <div className="meal-outside-notice">
      <strong>Outside meal periods</strong>
      <p>
        Some reservations have time slots that do not fit completely
        within the Breakfast, Lunch, or Dinner schedules.
        Please check your time-slot settings.
      </p>
      <ul>
        {pagedReservations
          .filter((item) => getMealPeriod(item) === 'outside')
          .map((item) => (
            <li key={item.id}>
              {item.diner_name || `Guest #${item.diner_id}`} —
              {formatDate(item.reservation_date)} — {item.slot_name || 'Unknown time slot'}
            </li>
          ))}
      </ul>
    </div>
  )}

  {filteredReservations.length === 0 && (
    <div className="empty-state compact">
      <strong>No matching reservations</strong>
      <p>Try changing your search or filters.</p>
    </div>
  )}
</div>

              </div>
              <div className="table-foot pager">
                <span>Showing {filteredReservations.length === 0 ? 0 : pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, filteredReservations.length)} of {filteredReservations.length} ({reservations.length} total)</span>
                {totalPages > 1 && <div className="pager-controls">
                  <button className="button button-soft" disabled={currentPage === 1} onClick={() => setResPage(currentPage - 1)}>← Prev</button>
                  <span>Page {currentPage} of {totalPages}</span>
                  <button className="button button-soft" disabled={currentPage === totalPages} onClick={() => setResPage(currentPage + 1)}>Next →</button>
                </div>}
              </div>
            </section>
          </section>
        )}

        {isHost && page === 'Time Slots' && (
          <section className="page-content">
            <div className="page-intro"><div><span className="eyebrow">DINING SCHEDULE</span><h2>Time slots</h2><p>Manage the reservation periods available to your diners.</p></div><div className="intro-count"><strong>{timeSlots.length}</strong><span>active time slots</span></div></div>
            <div className="slots-layout">
              <section className="content-card slot-form-card">
                <span className="eyebrow">{editingSlot ? 'EDIT SCHEDULE' : 'CREATE SCHEDULE'}</span><h3>{editingSlot ? 'Update time slot' : 'Add a time slot'}</h3><p className="card-description">Set a name and the start and end time for a dining period.</p>
                <form onSubmit={saveTimeSlot} className="slot-form">
                  <label htmlFor="slot-name">Slot name</label><input id="slot-name" value={slotForm.slot_name} onChange={(e) => setSlotForm({ ...slotForm, slot_name: e.target.value })} placeholder="e.g. Lunch" maxLength="50" required />
                  <div className="time-inputs"><div><label htmlFor="slot-start">Start time</label><input id="slot-start" type="time" value={slotForm.start_time} onChange={(e) => setSlotForm({ ...slotForm, start_time: e.target.value })} required /></div><div><label htmlFor="slot-end">End time</label><input id="slot-end" type="time" value={slotForm.end_time} onChange={(e) => setSlotForm({ ...slotForm, end_time: e.target.value })} required /></div></div>
                  <button className="button button-primary full-button" disabled={busy}>{editingSlot ? 'Save changes' : 'Create time slot'} <span>→</span></button>
                  {editingSlot && <button type="button" className="button button-soft full-button" onClick={resetSlotForm}>Cancel editing</button>}
                </form>
              </section>
              <section className="content-card slot-list-card">
                <div className="section-heading"><div><span className="eyebrow">YOUR SCHEDULE</span><h3>Available time slots</h3></div><span className="slot-total">{timeSlots.length} total</span></div>
                {timeSlots.length === 0 ? <div className="empty-state"><span>◷</span><strong>No time slots created</strong><p>Add a schedule to start accepting reservations.</p></div> : <div className="slot-list">
                  {timeSlots.map((slot) => <div className="slot-item" key={slot.id}>
                    <div className="slot-clock">◷</div><div className="slot-details"><strong>{slot.slot_name}</strong><span>{formatTime(slot.start_time)} – {formatTime(slot.end_time)}</span></div>
                    <div className="slot-actions"><button className="text-button" onClick={() => startEditingSlot(slot)}>Edit</button><button className="text-button delete-text" onClick={() => deleteTimeSlot(slot)}>Delete</button></div>
                  </div>)}
                </div>}
              </section>
            </div>
          </section>
        )}

        {isHost && page === 'Tables' && (
          <section className="page-content">
            <div className="page-intro"><div><span className="eyebrow">RESTAURANT FLOOR</span><h2>Tables</h2><p>Manage seating. Bookings are auto-assigned to the smallest free table that fits.</p></div><div className="intro-count"><strong>{tables.length}</strong><span>tables</span></div></div>
            <div className="slots-layout">
              <section className="content-card slot-form-card">
                <span className="eyebrow">{editingTable ? 'EDIT TABLE' : 'NEW TABLE'}</span><h3>{editingTable ? 'Update table' : 'Add a table'}</h3><p className="card-description">Set the table number, how many seats it has and whether it can be booked.</p>
                <form onSubmit={saveTable} className="slot-form">
                  <label htmlFor="table-number">Table number</label>
                  <input id="table-number" value={tableForm.table_number} onChange={(e) => setTableForm({ ...tableForm, table_number: e.target.value })} placeholder="e.g. T1" maxLength="20" required />
                  <label htmlFor="table-seats">Seat count</label>
                  <input id="table-seats" type="number" min="1" max="50" value={tableForm.seat_count} onChange={(e) => setTableForm({ ...tableForm, seat_count: e.target.value })} required />
                  <label htmlFor="table-status">Status</label>
                  <select id="table-status" value={tableForm.status} onChange={(e) => setTableForm({ ...tableForm, status: e.target.value })}>
                    <option value="available">Available</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                  <button className="button button-primary full-button">{editingTable ? 'Save changes' : 'Create table'} <span>→</span></button>
                  {editingTable && <button type="button" className="button button-soft full-button" onClick={resetTableForm}>Cancel editing</button>}
                </form>
              </section>
              <section className="content-card slot-list-card">
                <div className="section-heading"><div><span className="eyebrow">YOUR FLOOR</span><h3>All tables</h3></div><span className="slot-total">{tables.length} total</span></div>
                {tables.length === 0 ? <div className="empty-state"><span>▦</span><strong>No tables yet</strong><p>Add a table so diners can book.</p></div> : <div className="slot-list">
                  {tables.map((table) => <div className="slot-item" key={table.id}>
                    <div className="slot-clock">▦</div>
                    <div className="slot-details"><strong>Table {table.table_number}</strong><span>{table.seat_count} seats · <span className={`status status-${table.status}`}>{table.status}</span></span></div>
                    <div className="slot-actions"><button className="text-button" onClick={() => startEditingTable(table)}>Edit</button><button className="text-button delete-text" onClick={() => deleteTable(table)}>Delete</button></div>
                  </div>)}
                </div>}
              </section>
            </div>
          </section>
        )}

        {!isHost && page === 'My Reservations' && (
          <section className="page-content">
            <div className="page-intro"><div><span className="eyebrow">YOUR TABLE AWAITS</span><h2>My reservations</h2><p>Book a table and manage your upcoming visits.</p></div><div className="intro-count"><strong>{myReservations.length}</strong><span>my bookings</span></div></div>
            <div className="slots-layout">
              <section className="content-card slot-form-card">
                <span className="eyebrow">NEW BOOKING</span><h3>Book a table</h3><p className="card-description">Choose a date, a time slot and your party size. We assign the best available table.</p>
                <form onSubmit={createReservation} className="slot-form">
                  <label htmlFor="book-date">Date</label>
                  <input id="book-date" type="date" min={todayString()} value={bookingForm.reservation_date} onChange={(e) => setBookingForm({ ...bookingForm, reservation_date: e.target.value })} required />
                  <label htmlFor="book-slot">Time slot</label>
                  <select id="book-slot" value={bookingForm.time_slot_id} onChange={(e) => setBookingForm({ ...bookingForm, time_slot_id: e.target.value })} required>
                    <option value="">Select a time slot</option>
                    {timeSlots.map((slot) => <option key={slot.id} value={slot.id}>{slot.slot_name} · {formatTime(slot.start_time)} – {formatTime(slot.end_time)}</option>)}
                  </select>
                  <label htmlFor="book-party">Party size</label>
                  <input id="book-party" type="number" min="1" max="20" value={bookingForm.party_size} onChange={(e) => setBookingForm({ ...bookingForm, party_size: e.target.value })} required />
                  <button className="button button-primary full-button" disabled={busy}>{busy ? 'Booking...' : 'Book reservation'} <span>→</span></button>
                </form>
              </section>
              <section className="content-card slot-list-card">
                <div className="section-heading"><div><span className="eyebrow">YOUR BOOKINGS</span><h3>Upcoming &amp; past</h3></div><span className="slot-total">{myReservations.length} total</span></div>
                {myReservations.length === 0 ? <div className="empty-state"><span>✦</span><strong>No reservations yet</strong><p>Book your first table using the form.</p></div> : <div className="slot-list">
                  {myReservations.map((item) => {
                    const canCancel = ['pending', 'confirmed'].includes(item.status)
                    return <div className="slot-item" key={item.id}>
                      <div className="slot-clock">◷</div>
                      <div className="slot-details"><strong>{formatDate(item.reservation_date)} · {item.slot_name || 'Time slot'}</strong><span>{item.party_size} guests · Table {item.table_number || '—'} · <span className={`status status-${item.status}`}>{statusLabel(item.status)}</span></span></div>
                      <div className="slot-actions">{canCancel && <button className="text-button delete-text" onClick={() => cancelMyReservation(item)}>Cancel</button>}</div>
                    </div>
                  })}
                </div>}
              </section>
            </div>
          </section>
        )}
      

        <div className="bottom-logout-container">
          <button
            className="button button-soft bottom-logout"
            onClick={handleLogout}
            disabled={busy}
          >
            {busy ? 'Signing out...' : 'Sign out'}
          </button>
        </div>

     
      </main>
    </div>
  )
}
