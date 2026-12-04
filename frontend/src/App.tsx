import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import './App.css'

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

type User = { id: string; displayName: string; email: string }
type Member = { id: string; displayName: string; email: string }
type Group = { id: string; name: string; currency: string; inviteCode: string; members: Member[]; expenseCount: number }
type Expense = { id: string; note: string; amountCentavos: number; paidBy: string; paidByName: string; createdAt: string; shares: { userId: string; amountCentavos: number }[] }
type Balance = { userId: string; displayName: string; net: number }
type Payment = { from: string; fromName: string; to: string; toName: string; amountCentavos: number }

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.')
  return data as T
}

const money = (centavos: number, currency = 'PHP') => new Intl.NumberFormat('en-PH', { style: 'currency', currency, maximumFractionDigits: 2 }).format(centavos / 100)
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

function App() {
  const [user, setUser] = useState<User | null>(() => {
    try { return JSON.parse(localStorage.getItem('ambagan-demo-user') ?? 'null') as User | null } catch { return null }
  })
  const [groups, setGroups] = useState<Group[]>([])
  const [activeGroup, setActiveGroup] = useState<Group | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [balances, setBalances] = useState<Balance[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const [screen, setScreen] = useState<'groups' | 'new-group' | 'join' | 'expense'>('groups')

  const refreshGroups = useCallback(async (currentUser: User) => {
    setLoading(true)
    try {
      const result = await request<{ groups: Group[] }>(`/groups?userId=${encodeURIComponent(currentUser.id)}`)
      setGroups(result.groups)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not load groups.') }
    finally { setLoading(false) }
  }, [])

  const refreshGroup = useCallback(async (group: Group, currentUser: User) => {
    setActiveGroup(group)
    setLoading(true)
    try {
      const [expenseResult, balanceResult] = await Promise.all([
        request<{ expenses: Expense[] }>(`/groups/${group.id}/expenses?userId=${encodeURIComponent(currentUser.id)}`),
        request<{ balances: Balance[]; payments: Payment[] }>(`/groups/${group.id}/balances?userId=${encodeURIComponent(currentUser.id)}`),
      ])
      setExpenses(expenseResult.expenses)
      setBalances(balanceResult.balances)
      setPayments(balanceResult.payments)
      const updated = { ...group, expenseCount: expenseResult.expenses.length }
      setActiveGroup(updated)
      setGroups((current) => current.map((item) => item.id === group.id ? updated : item))
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not load this group.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { if (user) void refreshGroups(user) }, [user, refreshGroups])
  useEffect(() => { if (!notice) return; const timeout = window.setTimeout(() => setNotice(''), 4200); return () => window.clearTimeout(timeout) }, [notice])

  const myBalance = useMemo(() => balances.find((balance) => balance.userId === user?.id)?.net ?? 0, [balances, user])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setLoading(true)
    try {
      const result = await request<{ user: User }>('/dev/sign-in', { method: 'POST', body: JSON.stringify({ displayName: form.get('name'), email: form.get('email') }) })
      setUser(result.user)
      localStorage.setItem('ambagan-demo-user', JSON.stringify(result.user))
      setNotice(`Welcome, ${result.user.displayName.split(' ')[0]}!`)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Sign in failed.') }
    finally { setLoading(false) }
  }

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return
    const form = new FormData(event.currentTarget)
    setLoading(true)
    try {
      const result = await request<{ group: Group }>('/groups', { method: 'POST', body: JSON.stringify({ userId: user.id, name: form.get('name'), currency: form.get('currency') }) })
      setGroups((current) => [result.group, ...current]); setScreen('groups'); await refreshGroup(result.group, user); setNotice('Your group is ready to go.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not create group.') }
    finally { setLoading(false) }
  }

  async function joinGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return
    const form = new FormData(event.currentTarget)
    setLoading(true)
    try {
      const result = await request<{ group: Group }>('/groups/join', { method: 'POST', body: JSON.stringify({ userId: user.id, inviteCode: form.get('inviteCode') }) })
      setGroups((current) => current.some((group) => group.id === result.group.id) ? current : [result.group, ...current]); setScreen('groups'); await refreshGroup(result.group, user); setNotice(`You joined ${result.group.name}.`)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not join group.') }
    finally { setLoading(false) }
  }

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user || !activeGroup) return
    const form = new FormData(event.currentTarget)
    setLoading(true)
    try {
      await request(`/groups/${activeGroup.id}/expenses`, { method: 'POST', body: JSON.stringify({ userId: user.id, note: form.get('note'), amount: form.get('amount'), paidBy: user.id }) })
      setScreen('groups'); await refreshGroup(activeGroup, user); setNotice('Expense added and split equally.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not add expense.') }
    finally { setLoading(false) }
  }

  if (!user) return <main className="auth-layout"><div className="auth-art"><div className="brand brand-light"><span className="brand-mark">a</span> ambagan</div><div className="auth-art-copy"><span className="eyebrow">GOOD TIMES, SHARED</span><h1>Make room for<br />more <em>memories.</em></h1><p>Keep the plans moving and the money part simple.</p><div className="art-orbit orbit-one">✦</div><div className="art-orbit orbit-two">₱</div><div className="art-orbit orbit-three">☺</div><div className="art-sun" /></div><div className="art-footer">Simple shared expenses for your favorite people.</div></div><section className="auth-panel"><form className="auth-card" onSubmit={signIn}><span className="eyebrow">YOUR CIRCLE, IN ONE PLACE</span><h2>Welcome to<br />Ambagan</h2><p className="muted">Sign in to see what your group is up to.</p><label>Your name<input name="name" placeholder="e.g. Alex Reyes" autoComplete="name" required minLength={2} /></label><label>Email address<input name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></label><button className="button button-primary button-full" disabled={loading}>{loading ? 'Getting things ready…' : 'Continue'} <span aria-hidden="true">→</span></button><p className="fine-print">Local demo sign-in. No password or account is created.</p></form></section>{notice && <Toast text={notice} />}</main>

  return <main className="app-shell"><aside className="sidebar"><a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setActiveGroup(null); setScreen('groups') }}><span className="brand-mark">a</span> ambagan</a><div className="workspace-label">YOUR SPACE</div><button className={`nav-link ${!activeGroup ? 'selected' : ''}`} onClick={() => { setActiveGroup(null); setScreen('groups') }}><span className="nav-icon">▦</span> My groups <span className="nav-count">{groups.length}</span></button>{activeGroup && <button className="nav-link selected" onClick={() => { setActiveGroup(activeGroup); setScreen('groups') }}><span className="nav-icon">◉</span> {activeGroup.name}</button>}<div className="sidebar-spacer"/><div className="sidebar-note"><div className="note-sparkle">✦</div><strong>Good plans<br />start together.</strong><span>Keep your next get-together easy.</span></div><button className="profile-button" onClick={() => { setUser(null); setActiveGroup(null); localStorage.removeItem('ambagan-demo-user') }}><span className="avatar avatar-violet">{initials(user.displayName)}</span><span className="profile-copy"><strong>{user.displayName}</strong><small>{user.email}</small></span><span className="profile-menu">⌄</span></button></aside>
    <section className="main-panel"><header className="topbar"><div className="breadcrumbs"><span>Ambagan</span><b>/</b><strong>{activeGroup?.name ?? 'My groups'}</strong></div><div className="topbar-right"><span className="status-dot"/> All caught up <span className="topbar-divider"/><span className="avatar avatar-violet avatar-small">{initials(user.displayName)}</span></div></header><div className="content">
      {activeGroup ? <>
        <div className="page-heading group-heading"><div><button className="back-link" onClick={() => { setActiveGroup(null); setScreen('groups') }}>← All groups</button><div className="heading-row"><div className="group-cover">{activeGroup.name[0]?.toUpperCase()}</div><div><span className="eyebrow">YOUR GROUP</span><h1>{activeGroup.name}</h1><p className="muted">{activeGroup.members.length} members <span className="dot-sep">·</span> {activeGroup.expenseCount} expenses</p></div></div></div><div className="heading-actions"><button className="button button-secondary" onClick={async () => { try { await navigator.clipboard.writeText(activeGroup.inviteCode); setNotice(`Invite code ${activeGroup.inviteCode} copied.`) } catch { setNotice(`Share this invite code: ${activeGroup.inviteCode}`) } }}>↗ Share invite</button><button className="button button-primary" onClick={() => setScreen('expense')}>＋ Add expense</button></div></div>
        <div className="balance-banner"><div className="balance-icon">↗</div><div><span className="banner-label">YOUR GROUP BALANCE</span><strong className={myBalance >= 0 ? 'positive' : 'negative'}>{myBalance === 0 ? 'All settled up' : `${myBalance > 0 ? '+' : '−'}${money(Math.abs(myBalance), activeGroup.currency)}`}</strong></div><span className="banner-help">{myBalance > 0 ? 'You are owed in this group' : myBalance < 0 ? 'You owe in this group' : 'No one owes anything right now'}</span><span className="banner-spark">✳</span></div>
        <div className="dashboard-grid"><section className="card activity-card"><div className="card-heading"><div><span className="eyebrow">THE BREAKDOWN</span><h2>Recent expenses</h2></div><button className="text-button" onClick={() => setScreen('expense')}>＋ Add new</button></div>{expenses.length ? <div className="expense-list">{expenses.map((expense) => <div className="expense-row" key={expense.id}><div className="expense-symbol">{expense.note.toLowerCase().includes('food') || expense.note.toLowerCase().includes('dinner') ? '♨' : '✦'}</div><div className="expense-main"><strong>{expense.note}</strong><span>Paid by {expense.paidBy === user.id ? 'you' : expense.paidByName} <i>·</i> split between {expense.shares.length}</span></div><strong className="expense-amount">{money(expense.amountCentavos, activeGroup.currency)}</strong></div>)}</div> : <EmptyState icon="✦" title="No expenses yet" detail="Add your first shared expense to get the group started." action="Add an expense" onClick={() => setScreen('expense')} />}</section>
          <div className="right-column"><section className="card members-card"><div className="card-heading"><div><span className="eyebrow">THE CIRCLE</span><h2>Members <span className="count-pill">{activeGroup.members.length}</span></h2></div><button className="icon-button" aria-label="Copy invite code" onClick={() => { void navigator.clipboard.writeText(activeGroup.inviteCode); setNotice(`Invite code ${activeGroup.inviteCode} copied.`) }}>＋</button></div><div className="member-list">{activeGroup.members.map((member, index) => { const net = balances.find((item) => item.userId === member.id)?.net ?? 0; return <div className="member-row" key={member.id}><span className={`avatar avatar-${index % 4}`}>{initials(member.displayName)}</span><span className="member-name"><strong>{member.displayName}{member.id === user.id ? ' (you)' : ''}</strong><small>{member.id === activeGroup.members[0]?.id ? 'Group owner' : 'Member'}</small></span><span className={`member-net ${net > 0 ? 'positive' : net < 0 ? 'negative' : ''}`}>{net ? `${net > 0 ? '+' : '−'}${money(Math.abs(net), activeGroup.currency)}` : '—'}</span></div> })}</div><button className="invite-link" onClick={() => { void navigator.clipboard.writeText(activeGroup.inviteCode); setNotice(`Share code ${activeGroup.inviteCode} with your group.`) }}>Share invite code <span>{activeGroup.inviteCode} ↗</span></button></section><section className="card settle-card"><div className="settle-orb">↔</div><span className="eyebrow">KEEP IT EVEN</span><h3>Suggested paybacks</h3>{payments.length ? payments.map((payment, index) => <div className="payment-row" key={`${payment.from}-${payment.to}-${index}`}><span>{payment.from === user.id ? 'You' : payment.fromName} pays</span><strong>{money(payment.amountCentavos, activeGroup.currency)}</strong><span>to {payment.to === user.id ? 'you' : payment.toName}</span></div>) : <p className="muted small">You’re all square for now. Add an expense and we’ll figure out the rest.</p>}</section></div></div>
      </> : <>
        <div className="page-heading"><div><span className="eyebrow">THURSDAY, DECEMBER 4</span><h1>Hey, {user.displayName.split(' ')[0]} <span className="wave">✳</span></h1><p className="muted">Your favorite people and plans, all in one place.</p></div><div className="heading-actions"><button className="button button-secondary" onClick={() => setScreen('join')}>↗ Join a group</button><button className="button button-primary" onClick={() => setScreen('new-group')}>＋ Create group</button></div></div>
        <div className="welcome-strip"><div className="welcome-decoration">✳</div><div><span className="eyebrow">LITTLE PLANS, BIG MEMORIES</span><h2>Better together.</h2><p>Start a group for your next meal, trip, or just because.</p></div><button className="button button-light" onClick={() => setScreen('new-group')}>Start a group <span>→</span></button></div>
        <div className="section-title"><div><span className="eyebrow">YOUR PEOPLE</span><h2>My groups <span className="count-pill">{groups.length}</span></h2></div><button className="text-button" onClick={() => setScreen('join')}>Have an invite code? <span>Join group →</span></button></div>
        {loading && !groups.length ? <div className="loading-card">Loading your groups…</div> : groups.length ? <div className="group-grid">{groups.map((group, index) => <button className="group-card" key={group.id} onClick={() => void refreshGroup(group, user)}><div className={`group-art art-${index % 4}`}><span>{group.name[0]?.toUpperCase()}</span><i>✳</i><b>✦</b></div><div className="group-card-body"><div className="group-card-title"><h3>{group.name}</h3><span className="arrow-circle">↗</span></div><p className="muted">{group.members.length} members <span className="dot-sep">·</span> {group.expenseCount} expenses</p><div className="group-card-footer"><div className="avatar-stack">{group.members.slice(0, 3).map((member, i) => <span className={`avatar avatar-${i % 4}`} key={member.id}>{initials(member.displayName)}</span>)}</div><span className="currency-chip">{group.currency}</span></div></div></button>)}</div> : <div className="empty-groups"><div className="empty-illustration"><span>✳</span><i>☺</i><b>₱</b></div><h2>Your groups will feel right at home.</h2><p>Create a group for your next plan or join one with an invite code.</p><div className="empty-actions"><button className="button button-primary" onClick={() => setScreen('new-group')}>＋ Create your first group</button><button className="button button-secondary" onClick={() => setScreen('join')}>Join with an invite</button></div></div>}
      </>}
      </div></section>
      {screen !== 'groups' && <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setScreen('groups') }}><section className="modal" role="dialog" aria-modal="true"><button className="modal-close" aria-label="Close" onClick={() => setScreen('groups')}>×</button><span className="eyebrow">{screen === 'new-group' ? 'BRING YOUR PEOPLE TOGETHER' : screen === 'join' ? 'YOUR PEOPLE INVITED YOU' : 'ADD TO THE GROUP TAB'}</span><h2>{screen === 'new-group' ? 'Create a group' : screen === 'join' ? 'Join a group' : 'Add an expense'}</h2><p className="muted modal-intro">{screen === 'new-group' ? 'Give this little corner of Ambagan a name.' : screen === 'join' ? 'Enter the invite code shared by your group owner.' : `Everyone in ${activeGroup?.name} will get an equal share.`}</p>{screen === 'new-group' && <form onSubmit={createGroup}><label>Group name<input name="name" placeholder="e.g. Weekend in La Union" required maxLength={60} autoFocus /></label><label>Currency<select name="currency" defaultValue="PHP"><option value="PHP">PHP — Philippine peso</option><option value="USD">USD — US dollar</option><option value="SGD">SGD — Singapore dollar</option></select></label><button className="button button-primary button-full" disabled={loading}>{loading ? 'Creating…' : 'Create group'} <span>→</span></button></form>}{screen === 'join' && <form onSubmit={joinGroup}><label>Invite code<input name="inviteCode" placeholder="e.g. 8F4K2Q" required minLength={4} maxLength={12} autoFocus /></label><button className="button button-primary button-full" disabled={loading}>{loading ? 'Joining…' : 'Join group'} <span>→</span></button></form>}{screen === 'expense' && <form onSubmit={addExpense}><label>What was it for?<input name="note" placeholder="e.g. Dinner at Aling Nena’s" required maxLength={100} autoFocus /></label><label>Total amount<input name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required /></label><div className="split-preview"><span>Equal split among {activeGroup?.members.length} members</span><strong>{money(0, activeGroup?.currency)}</strong></div><button className="button button-primary button-full" disabled={loading}>{loading ? 'Adding…' : 'Add expense'} <span>→</span></button></form>}</section></div>}
      {notice && <Toast text={notice} />}
    </main>
}

function EmptyState({ icon, title, detail, action, onClick }: { icon: string; title: string; detail: string; action: string; onClick: () => void }) { return <div className="empty-state"><span className="empty-state-icon">{icon}</span><strong>{title}</strong><p>{detail}</p><button className="text-button" onClick={onClick}>{action} →</button></div> }
function Toast({ text }: { text: string }) { return <div className="toast" role="status"><span>✳</span>{text}</div> }

export default App
