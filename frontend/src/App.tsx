import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { type Plan, type User } from './planTypes'
import OptionVoting from './OptionVoting'
import FinalizePlan from './FinalizePlan'
import EventDetails from './EventDetails'
import Settings, { MenuIcon } from './Settings'
import './App.css'

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'
type Screen = 'home' | 'plans' | 'create' | 'plan' | 'event' | 'settings' | 'invite' | 'signin'

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.')
  return data as T
}
const json = (value: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(value) })
const prettyDate = (date: string) => new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const localDate = () => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 10) }

function App() {
  const [user, setUser] = useState<User | null>(() => { try { return JSON.parse(localStorage.getItem('taraplan-demo-user') ?? 'null') as User | null } catch { return null } })
  const [screen, setScreen] = useState<Screen>('home')
  const [plans, setPlans] = useState<Plan[]>([])
  const [activePlan, setActivePlan] = useState<Plan | null>(null)
  const [invite, setInvite] = useState<Plan | null>(null)
  const [inviteToken, setInviteToken] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const [afterSignIn, setAfterSignIn] = useState('')
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)


  const loadInvite = useCallback(async (token: string, userId?: string) => {
    setInviteToken(token)
    setLoading(true)
    try { const result = await request<{ plan: Plan }>(`/invites/${encodeURIComponent(token)}${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`); setInvite(result.plan); setScreen('invite') }
    catch (error) { setInvite(null); setNotice(error instanceof Error ? error.message : 'Could not open this invitation.'); setScreen('invite') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    const syncRoute = () => {
      const path = window.location.pathname
      const token = path.match(/^\/invite\/([^/]+)/)?.[1]
      const planId = path.match(/^\/plans\/([^/]+)/)?.[1]
      const isEvent = Boolean(planId && path.endsWith('/event'))
      if (token) { void loadInvite(decodeURIComponent(token), user?.id); return }
      if (planId && user) {
        setLoading(true)
        void request<{ plan: Plan }>(`/plans/${encodeURIComponent(planId)}?userId=${encodeURIComponent(user.id)}`).then(({ plan }) => { setActivePlan(plan); const showEvent = Boolean(plan.finalizedAt); setScreen(showEvent ? 'event' : 'plan'); if (showEvent && !isEvent) window.history.replaceState({}, '', `/plans/${plan.id}/event`); if (!showEvent && isEvent) window.history.replaceState({}, '', `/plans/${plan.id}`) }).catch((error) => setNotice(error instanceof Error ? error.message : 'Could not open this plan.')).finally(() => setLoading(false))
        return
      }
      if (path === '/settings') setScreen(user ? 'settings' : 'signin')
      else if (path === '/plans') setScreen(user ? 'plans' : 'signin')
      else if (path === '/plans/new') setScreen(user ? 'create' : 'signin')
      else setScreen(user ? 'plans' : 'home')
    }
    syncRoute()
    window.addEventListener('popstate', syncRoute)
    return () => window.removeEventListener('popstate', syncRoute)
  }, [loadInvite, user])

  useEffect(() => {
    if (!user) return
    const controller = new AbortController()
    void request<{ plans: Plan[] }>(
      `/plans?userId=${encodeURIComponent(user.id)}`,
      { signal: controller.signal },
    )
      .then(({ plans: nextPlans }) => {
        if (!controller.signal.aborted) setPlans(nextPlans)
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setNotice(error instanceof Error ? error.message : 'Could not load your plans.')
      })
    return () => controller.abort()
  }, [user])
  useEffect(() => { if (!notice) return; const id = window.setTimeout(() => setNotice(''), 4500); return () => window.clearTimeout(id) }, [notice])

  function navigate(path: string, next: Screen) { window.history.pushState({}, '', path); setScreen(next); window.scrollTo(0, 0) }
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setLoading(true)
    try {
      const result = await request<{ user: User }>('/dev/sign-in', json({ displayName: form.get('name'), email: form.get('email') }))
      setUser(result.user); localStorage.setItem('taraplan-demo-user', JSON.stringify(result.user)); localStorage.setItem('ambagan-demo-user', JSON.stringify(result.user))
      if (afterSignIn) { const target = afterSignIn; setAfterSignIn(''); window.history.replaceState({}, '', target); if (target.startsWith('/invite/')) void loadInvite(decodeURIComponent(target.split('/').pop() ?? ''), result.user.id); else navigate('/plans', 'plans') }
      else navigate('/plans', 'plans')
      setNotice(`Welcome, ${result.user.displayName.split(' ')[0]}.`)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not sign in.') } finally { setLoading(false) }
  }
  function requireSignIn(path = window.location.pathname) { setAfterSignIn(path); navigate('/signin', 'signin') }

  async function createPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return
    const form = new FormData(event.currentTarget); const mode = String(form.get('dateMode')) as 'poll' | 'fixed'
    const dates = mode === 'poll' ? [...new Set(form.getAll('dates').map(String).filter(Boolean))] : []
    setLoading(true)
    try {
      const result = await request<{ plan: Plan }>('/plans', json({ userId: user.id, title: form.get('title'), note: form.get('note'), dateMode: mode, dates, fixedDate: form.get('fixedDate'), votingDeadline: form.get('votingDeadline') }))
      setPlans((old) => [result.plan, ...old]); setActivePlan(result.plan); navigate(`/plans/${result.plan.id}`, 'plan'); setNotice('Your plan is ready. Share the invite when you’re ready.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not create the plan.') } finally { setLoading(false) }
  }
  async function respond(response: 'joined' | 'declined') {
    if (!user) { requireSignIn(`/invite/${inviteToken}`); return }
    setLoading(true)
    try {
      const result = await request<{ plan: Plan }>(`/invites/${encodeURIComponent(inviteToken)}/respond`, json({ userId: user.id, response }))
      if (response === 'joined') { setActivePlan(result.plan); setPlans((old) => [result.plan, ...old.filter((p) => p.id !== result.plan.id)]); navigate(`/plans/${result.plan.id}${result.plan.finalizedAt ? '/event' : ''}`, result.plan.finalizedAt ? 'event' : 'plan'); setNotice(result.plan.finalizedAt ? 'You joined the event.' : 'You joined the plan. Pick every date you’re free.') }
      else { setInvite({ ...invite!, viewerResponse: 'declined' }); setNotice('You declined the invitation. You can change your response from this link.') }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save your response.') } finally { setLoading(false) }
  }
  async function saveAvailability(dates: string[]) {
    if (!user || !activePlan) return
    setLoading(true)
    try { const result = await request<{ plan: Plan }>(`/plans/${activePlan.id}/availability`, json({ userId: user.id, dates })); setActivePlan(result.plan); setPlans((old) => old.map((item) => item.id === result.plan.id ? result.plan : item)); setNotice('Your availability is saved.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save your dates.') } finally { setLoading(false) }
  }
  async function addDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user || !activePlan) return
    const data = new FormData(event.currentTarget); const dates = data.getAll('moreDates').map(String).filter(Boolean)
    setLoading(true)
    const formElement = event.currentTarget
    const votingDeadline = String(data.get('votingDeadline') ?? '')
    try { const result = await request<{ plan: Plan }>(`/plans/${activePlan.id}/dates`, json({ userId: user.id, dates, votingDeadline })); setActivePlan(result.plan); setPlans((old) => old.map((item) => item.id === result.plan.id ? result.plan : item)); formElement.reset(); setNotice('New date options added. Ask everyone to review them.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Could not add dates.') } finally { setLoading(false) }
  }
  async function copyInvite(plan: Plan) {
    const token = plan.inviteToken
    if (!token) { setNotice('Open this plan again to refresh its invite link.'); return }
    const url = `${window.location.origin}/invite/${token}`
    try { await navigator.clipboard.writeText(url); setNotice('Invite link copied. Send it to your group.') } catch { window.prompt('Copy and share this invitation link:', url) }
  }

  const heading = useMemo(() => screen === 'create' ? 'Start with the basics' : screen === 'plans' ? 'Plans worth looking forward to.' : '', [screen])
  if (screen === 'signin') return <main className="auth-screen"><Brand onClick={() => navigate('/', 'home')} /><section className="auth-card"><span className="eyebrow">A LITTLE PLANNING GOES A LONG WAY</span><h1>Welcome to TaraPlan</h1><p>Sign in to create a plan or respond to your friend’s invitation.</p><form onSubmit={signIn}><label>Your name<input name="name" placeholder="e.g. Alex Rivera" required minLength={2} autoComplete="name" /></label><label>Email address<input name="email" type="email" placeholder="you@example.com" required autoComplete="email" /></label><button className="button primary full" disabled={loading}>{loading ? 'One moment…' : 'Continue'} <span>→</span></button></form><small>This prototype uses local demo sign-in. No password is needed.</small></section>{notice && <Toast text={notice} />}</main>

  if (screen === 'home') return <main className="landing"><header className="site-header"><Brand onClick={() => navigate('/', 'home')} /><div className="site-actions"><button className="button quiet" onClick={() => user ? navigate('/plans', 'plans') : navigate('/signin', 'signin')}>Sign in</button><button className="button primary" onClick={() => user ? navigate('/plans/new', 'create') : requireSignIn('/plans/new')}>Make a plan <span>→</span></button></div></header><section className="hero"><div className="hero-copy"><span className="eyebrow">GOOD PLANS START WITH A NOTE</span><h1>Make a plan<br />everyone can <em>say yes to.</em></h1><p>Bring the idea, dates, and little details together. Your group makes the plan as it goes.</p><div className="hero-actions"><button className="button primary" onClick={() => user ? navigate('/plans/new', 'create') : requireSignIn('/plans/new')}>Create a plan <span>→</span></button><button className="button outline" onClick={() => navigate('/plans', 'plans')}>See my plans</button></div><div className="hero-note"><span className="note-icon">✳</span><span><strong>Plans made together.</strong><br />No one has to figure it all out alone.</span></div></div><div className="hero-art" aria-label="An example of a shared group plan"><div className="art-sun"/><div className="art-wave"/><div className="floating-note note-top"><span className="note-tag">A DAY OUT</span><strong>Beach day,<br />if we’re all free</strong><span className="note-foot">4 dates to check · 8 people</span></div><div className="floating-note note-bottom"><span className="avatar-dot">A</span><span><strong>Alex shared a plan</strong><small>Pick every date that works</small></span><span className="tiny-check">✓</span></div><span className="art-sticker">together<br />is the plan</span></div></section><section className="landing-bottom"><span>FROM “WE SHOULD”</span><span className="line"/><span>TO A DAY THAT WORKS</span><span className="line"/><span>ONE EASY STEP AT A TIME</span></section>{notice && <Toast text={notice} />}</main>

  if (screen === 'invite') return <main className="invite-screen"><Brand onClick={() => navigate('/', 'home')} /><section className="invite-card"><span className="eyebrow">YOU’RE INVITED</span>{loading && !invite ? <h1>Opening your invitation…</h1> : invite ? <><h1>{invite.title}</h1><p className="invite-by">A plan from <strong>{invite.ownerName}</strong></p>{invite.note && <p className="invite-note">{invite.note}</p>}<div className="invite-facts"><div><span>DATE</span><strong>{invite.dateMode === 'fixed' ? prettyDate(invite.fixedDate!) : `${invite.dates.length} dates to check`}</strong></div><div><span>PEOPLE</span><strong>{invite.joinedCount} joined</strong></div></div>{invite.dateMode === 'poll' && <div className="invite-date-list"><span className="eyebrow">DATES IN THE POLL</span>{invite.dates.map((date) => <div key={date}>{prettyDate(date)}<span>{invite.availabilityCounts.find((item) => item.date === date)?.count ?? 0} free</span></div>)}</div>}{invite.options.length > 0 && <div className="invite-date-list"><span className="eyebrow">PLAN IDEAS</span>{invite.options.map((option) => <div className="invite-option" key={option.id}><span><strong>{option.title}</strong>{option.location && <small>{option.location}</small>}</span>{option.estimatedCostPerPerson !== undefined && <b>PHP {option.estimatedCostPerPerson.toLocaleString("en-PH")} / person</b>}</div>)}</div>}{invite.viewerResponse === 'joined' ? <><div className="accepted"><span>✓</span><div><strong>You’re on the plan.</strong><small>Change your date choices anytime before the voting deadline.</small></div></div><button className="button primary full" onClick={() => { setActivePlan(invite); setPlans((old) => [invite, ...old.filter((plan) => plan.id !== invite.id)]); navigate(`/plans/${invite.id}${invite.finalizedAt ? "/event" : ""}`, invite.finalizedAt ? 'event' : 'plan') }}>Open the plan <span>→</span></button></> : <div className="invite-actions"><button className="button primary full" disabled={loading} onClick={() => void respond('joined')}>{invite.viewerResponse === 'declined' ? 'Change to joining' : 'Join this plan'} <span>→</span></button>{invite.viewerResponse !== 'declined' && <button className="button quiet full" disabled={loading} onClick={() => void respond('declined')}>Can’t make it</button>}</div>}<p className="invite-help">You can update your response later using this same invitation.</p></> : <><h1>This invitation isn’t available.</h1><p>Ask the organizer for a fresh invite link.</p></>}</section>{notice && <Toast text={notice} />}</main>

  return <main className="workspace"><header className="workspace-header"><Brand onClick={() => navigate('/plans', 'plans')} /><nav><button className={screen === 'plans' ? 'nav-active' : ''} onClick={() => navigate('/plans', 'plans')}>My plans</button></nav><div className="user-menu"><button className="profile-trigger" aria-haspopup="menu" aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen((open) => !open)}><span>{user?.displayName}</span><span className="avatar"><MenuIcon name="person" /></span></button>{accountMenuOpen && <div className="account-menu" role="menu"><div className="account-menu-person"><strong>{user?.displayName}</strong><span>{user?.email}</span></div><button role="menuitem" onClick={() => { setAccountMenuOpen(false); navigate('/', 'home') }}><MenuIcon name="home" /><span>Go home</span></button><button role="menuitem" onClick={() => { setAccountMenuOpen(false); navigate('/settings', 'settings') }}><MenuIcon name="settings" /><span>Settings</span></button><button role="menuitem" onClick={() => { setAccountMenuOpen(false); setConfirmLogout(true) }}><MenuIcon name="logout" /><span>Log out</span></button><button className="account-delete-link" role="menuitem" onClick={() => { setAccountMenuOpen(false); navigate('/settings?delete=1', 'settings') }}><MenuIcon name="trash" /><span>Delete account</span></button></div>}</div></header><div className={`workspace-content ${screen === 'event' ? 'workspace-content-empty' : ''}`}>
    {screen === 'plans' && <><div className="page-title"><div><span className="eyebrow">YOUR PEOPLE, YOUR PLANS</span><h1>{heading}</h1><p>Little get-togethers, thought through together.</p></div><button className="button primary" onClick={() => navigate('/plans/new', 'create')}>＋ New plan</button></div>{loading && !plans.length ? <div className="empty-panel">Loading your plans…</div> : plans.length ? <div className="plan-grid">{plans.map((plan) => <button className="plan-card" key={plan.id} onClick={() => { setActivePlan(plan); navigate(`/plans/${plan.id}${plan.finalizedAt ? "/event" : ""}`, plan.finalizedAt ? 'event' : 'plan') }}><span className="plan-spark">✳</span><span className="eyebrow">{plan.dateMode === 'fixed' ? 'DATE SET' : 'FINDING A DATE'}</span><h2>{plan.title}</h2><p>{plan.note || 'A little space for the details to take shape.'}</p><div className="plan-card-bottom"><span>{plan.dateMode === 'fixed' ? prettyDate(plan.fixedDate!) : `${plan.dates.length} date options`}</span><span>{plan.joinedCount} {plan.joinedCount === 1 ? 'person' : 'people'} <b>→</b></span></div></button>)}</div> : <div className="empty-panel"><span className="empty-doodle">✳</span><h2>Nothing on the calendar yet.</h2><p>Start with an idea. Your friends can help shape the rest.</p><button className="button primary" onClick={() => navigate('/plans/new', 'create')}>Create your first plan <span>→</span></button></div>}</>}
    {screen === 'create' && <><button className="back" onClick={() => navigate('/plans', 'plans')}>← Back to my plans</button><div className="form-layout"><section className="form-intro"><span className="eyebrow">A PLAN TAKES SHAPE TOGETHER</span><h1>{heading}</h1><p>Start with what you know. You can sort out the rest with everyone you invite.</p><div className="form-aside"><span>01</span><p><strong>Keep it simple.</strong><br />Name the idea and add dates if they’re still flexible.</p></div></section><form className="plan-form" onSubmit={createPlan}><label>What are you planning?<input name="title" required minLength={3} maxLength={100} placeholder="e.g. A free day we can all say yes to" /></label><label>A note for your group <span className="optional">Optional</span><textarea name="note" maxLength={500} rows={3} placeholder="Any context, ideas, or things to keep in mind?" /></label><DateModeFields /><button className="button primary full" disabled={loading}>{loading ? 'Making your plan…' : 'Create plan'} <span>→</span></button><p className="form-privacy">TaraPlan helps your group decide. It doesn’t collect or move money.</p></form></div></>}
    {screen === 'settings' && user && <Settings user={user} openDeleteOnLoad={window.location.search.includes('delete=1')} onUserChange={(updated) => { setUser(updated); localStorage.setItem('taraplan-demo-user', JSON.stringify(updated)); localStorage.setItem('ambagan-demo-user', JSON.stringify(updated)) }} onDeleteAccount={() => { setUser(null); setPlans([]); setActivePlan(null); localStorage.removeItem('taraplan-demo-user'); localStorage.removeItem('ambagan-demo-user'); navigate('/', 'home'); setNotice('Your demo account and planning data have been deleted.') }} onBack={() => navigate('/plans', 'plans')} notify={setNotice} />}
    {screen === 'plan' && activePlan && <><button className="back" onClick={() => navigate('/plans', 'plans')}>← My plans</button><div className="plan-head"><div><span className="eyebrow">{activePlan.dateMode === 'fixed' ? `DATE SET · ${prettyDate(activePlan.fixedDate!)}` : 'PICK A DATE TOGETHER'}</span><h1>{activePlan.title}</h1>{activePlan.note && <p>{activePlan.note}</p>}<span className="muted">Created by {activePlan.ownerName} · {activePlan.joinedCount} {activePlan.joinedCount === 1 ? 'person' : 'people'}</span></div><button className="button primary" onClick={() => void copyInvite(activePlan)}>↗ Invite people</button></div>{activePlan.dateMode === 'poll' && <section className="section-card"><div className="section-heading"><div><span className="eyebrow">01 / FIND A DATE</span><h2>When can everyone make it?</h2></div><div className="poll-status">{activePlan.availabilityReplyCount} / {activePlan.joinedCount} replied{activePlan.votingDeadline && <span>Replies by {prettyDate(activePlan.votingDeadline)}</span>}</div></div><p className="section-copy">Pick every date you’re free. You can change your choices later.</p><div className="date-options">{activePlan.dates.map((date) => { const picked = activePlan.myAvailability?.includes(date); const count = activePlan.availabilityCounts.find((item) => item.date === date)?.count ?? 0; return <button key={date} className={`date-option ${picked ? 'picked' : ''}`} disabled={loading} onClick={() => void saveAvailability(picked ? (activePlan.myAvailability ?? []).filter((d) => d !== date) : [...(activePlan.myAvailability ?? []), date])}><span>{prettyDate(date)}</span><strong>{count} free</strong><span className="pick-mark">{picked ? '✓' : '+'}</span></button> })}</div>{activePlan.dates.length === 0 && <p className="soft-warning">No date options yet. The organizer can add some below.</p>}{activePlan.dates.length > 0 && <p className="date-recovery">{activePlan.ownerId === user?.id ? 'No date works for everyone? Add more options below, then share the plan again.' : 'None of these dates work? Let the organizer know so they can add more options.'}</p>}{activePlan.ownerId === user?.id && <form className="add-dates" onSubmit={addDates}><div className="add-date-fields"><label>Add date options <small>You can add dates after the poll starts.</small><div className="date-inputs"><input type="date" name="moreDates" min={localDate()} required /><input type="date" name="moreDates" min={localDate()} /></div></label><label>{activePlan.votingDeadline && activePlan.votingDeadline < localDate() ? 'Reopen replies until' : 'Extend reply deadline'} <small>{activePlan.votingDeadline && activePlan.votingDeadline < localDate() ? 'Set a new date so everyone can respond.' : 'Optional. Leave blank to keep the current deadline.'}</small><input type="date" name="votingDeadline" min={localDate()} required={Boolean(activePlan.votingDeadline && activePlan.votingDeadline < localDate())} /></label></div><button className="button outline" disabled={loading}>＋ Add dates</button></form>}</section>}{activePlan.dateMode === 'fixed' && <section className="section-card fixed-date-card"><span className="eyebrow">THE DAY IS SET</span><h2>{prettyDate(activePlan.fixedDate!)}</h2><p>Share the plan with your group so everyone has the details.</p><button className="button outline" onClick={() => void copyInvite(activePlan)}>↗ Copy invite link</button></section>}<OptionVoting plan={activePlan} userId={user?.id ?? ""} onPlanChange={(updated) => { setActivePlan(updated); setPlans((old) => old.map((item) => item.id === updated.id ? updated : item)) }} notify={setNotice} /><FinalizePlan plan={activePlan} userId={user?.id ?? ""} onPlanChange={(updated) => { setActivePlan(updated); setPlans((old) => old.map((item) => item.id === updated.id ? updated : item)) }} onOpenEvent={() => navigate(`/plans/${activePlan.id}/event`, 'event')} notify={setNotice} /></>}
  </div>{screen === "event" && activePlan && user && <EventDetails plan={activePlan} user={user} onPlanChange={(updated) => { setActivePlan(updated); setPlans((old) => old.map((item) => item.id === updated.id ? updated : item)) }} onBack={() => navigate("/plans", "plans")} onDelete={() => { setPlans((old) => old.filter((item) => item.id !== activePlan.id)); setActivePlan(null); navigate('/plans', 'plans'); setNotice('The event and all its data have been deleted.') }} notify={setNotice} />}{confirmLogout && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmLogout(false) }}><section className="option-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-title"><button className="dialog-close" aria-label="Close dialog" onClick={() => setConfirmLogout(false)}>×</button><span className="eyebrow">YOUR ACCOUNT</span><h2 id="logout-title">Log out of TaraPlan?</h2><p className="dialog-intro">Your plans will stay saved in this demo. You can sign in again with the same email.</p><div className="dialog-actions"><button className="button outline" onClick={() => setConfirmLogout(false)}>Stay signed in</button><button className="button primary" onClick={() => { setConfirmLogout(false); setUser(null); localStorage.removeItem('taraplan-demo-user'); localStorage.removeItem('ambagan-demo-user'); navigate('/', 'home') }}>Log out</button></div></section></div>}{notice && <Toast text={notice} />}</main>
}

function DateModeFields() {
  const [mode, setMode] = useState<'poll' | 'fixed'>('poll')
  return <>
    <fieldset><legend>How should you choose the date?</legend>
      <label className="choice"><input type="radio" name="dateMode" value="poll" checked={mode === 'poll'} onChange={() => setMode('poll')} /><span><strong>Find a day that works</strong><small>Everyone can pick all dates they’re free.</small></span></label>
      <label className="choice"><input type="radio" name="dateMode" value="fixed" checked={mode === 'fixed'} onChange={() => setMode('fixed')} /><span><strong>The date is already set</strong><small>Add one confirmed date for everyone.</small></span></label>
    </fieldset>
    <div className={mode === 'poll' ? '' : 'hidden'}>
      <label>Possible dates <span className="optional">Add one or more</span><div className="date-inputs"><input type="date" name="dates" min={localDate()} required={mode === 'poll'} /><input type="date" name="dates" min={localDate()} /><input type="date" name="dates" min={localDate()} /></div><small className="field-help">Your group can choose every date that works for them.</small></label>
      <label>Voting deadline <span className="optional">Optional</span><input type="date" name="votingDeadline" min={localDate()} /></label>
    </div>
    <div className={mode === 'fixed' ? '' : 'hidden'}><label>Confirmed event date<input type="date" name="fixedDate" min={localDate()} required={mode === 'fixed'} /></label></div>
  </>
}
function Brand({ onClick }: { onClick: () => void }) { return <button className="brand" onClick={onClick}><span className="brand-mark"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 25 20 15l10 10"/><circle cx="10" cy="25" r="3"/><circle cx="20" cy="15" r="3"/><circle cx="30" cy="25" r="4"/></svg></span><span>TaraPlan</span></button> }
function Toast({ text }: { text: string }) { return <div className="toast" role="status">{text}</div> }
export default App
