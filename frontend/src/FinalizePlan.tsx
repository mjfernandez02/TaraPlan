import { useState } from 'react'
import type { Plan } from './planTypes'

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'
const formatDate = (date: string) => new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'Could not finalize this plan.')
  return data as T
}

export default function FinalizePlan({ plan, userId, onPlanChange, onOpenEvent, notify }: { plan: Plan; userId: string; onPlanChange: (plan: Plan) => void; onOpenEvent: () => void; notify: (message: string) => void }) {
  const [date, setDate] = useState(plan.finalDate ?? (plan.dateMode === 'fixed' ? plan.fixedDate ?? '' : ''))
  const [optionId, setOptionId] = useState(plan.finalOptionId ?? '')
  const [timeDialog, setTimeDialog] = useState(false)
  const [confirmDialog, setConfirmDialog] = useState(false)
  const [hour, setHour] = useState('08')
  const [minute, setMinute] = useState('00')
  const [period, setPeriod] = useState('AM')
  const [time, setTime] = useState(plan.eventTime ?? '')
  const [busy, setBusy] = useState(false)
  const option = plan.options.find((item) => item.id === optionId)
  const pendingDateReplies = plan.dateMode === 'poll' ? Math.max(0, plan.joinedCount - plan.availabilityReplyCount) : 0
  const pendingOptionVotes = plan.options.length ? Math.max(0, plan.joinedCount - plan.optionVoteReplyCount) : 0

  async function finalize() {
    setBusy(true)
    try {
      const result = await send<{ plan: Plan }>(`/plans/${plan.id}/finalize`, { userId, date, optionId, eventTime: time, eventLocation: option?.location ?? '' })
      onPlanChange(result.plan); setConfirmDialog(false); notify('Plan finalized. The event details are ready.'); onOpenEvent()
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not finalize the plan.') }
    finally { setBusy(false) }
  }

  if (plan.finalizedAt) return <section className="finalized-banner"><div><span className="eyebrow">THE PLAN IS SET</span><strong>{plan.finalDate ? formatDate(plan.finalDate) : 'Event details ready'}</strong><p>The date and idea are settled. Open the event page to organize the details.</p></div><button className="button primary" onClick={onOpenEvent}>Open event page <span>→</span></button></section>
  if (plan.ownerId !== userId) return <section className="finalize-waiting"><span className="eyebrow">NEXT / FINALIZE TOGETHER</span><strong>Waiting for the organizer to confirm the plan.</strong><p>They’ll choose the event date and the group’s preferred idea. You can still update your availability and vote while replies are open.</p></section>

  return <>
    <section className="finalize-card">
      <div className="section-heading"><div><span className="eyebrow">NEXT / CONFIRM THE PLAN</span><h2>Ready to make it official?</h2></div><span className="finalize-mark">03</span></div>
      <p className="section-copy">Choose the date and idea your group settled on. You can add the event time now or update it later.</p>
      {(pendingDateReplies > 0 || pendingOptionVotes > 0) && <div className="reply-reminder"><span aria-hidden="true">i</span><p><strong>{[pendingDateReplies > 0 ? `${pendingDateReplies} ${pendingDateReplies === 1 ? 'person has' : 'people have'} not replied with dates` : '', pendingOptionVotes > 0 ? `${pendingOptionVotes} ${pendingOptionVotes === 1 ? 'person has' : 'people have'} not voted on an idea` : ''].filter(Boolean).join(' · ')}.</strong> You can finalize now or wait for more replies.</p></div>}
      <div className="finalize-fields">
        <label>Event date<select value={date} onChange={(event) => setDate(event.target.value)}><option value="">Choose a date</option>{(plan.dateMode === 'fixed' ? (plan.fixedDate ? [plan.fixedDate] : []) : plan.dates).map((item) => <option key={item} value={item}>{formatDate(item)}</option>)}</select></label>
        {plan.options.length > 0 && <label>Preferred idea<select value={optionId} onChange={(event) => setOptionId(event.target.value)}><option value="">Choose an idea</option>{plan.options.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.voteCount} {item.voteCount === 1 ? 'vote' : 'votes'}</option>)}</select></label>}
        <div className="time-choice"><span>Event time <small>Optional</small></span><button className="button outline" onClick={() => setTimeDialog(true)}>{time || 'Choose time'} <span aria-hidden="true">◷</span></button></div>
      </div>
      <div className="finalize-bottom"><span>After you confirm, this plan opens as an event page for the details.</span><button className="button primary" disabled={!date || (plan.options.length > 0 && !optionId)} onClick={() => setConfirmDialog(true)}>Finalize plan <span>→</span></button></div>
    </section>
    {timeDialog && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setTimeDialog(false) }}><section className="option-dialog time-dialog" role="dialog" aria-modal="true" aria-labelledby="time-dialog-title"><button className="dialog-close" aria-label="Close dialog" onClick={() => setTimeDialog(false)}>×</button><span className="eyebrow">EVENT DETAILS</span><h2 id="time-dialog-title">Choose a start time</h2><p className="dialog-intro">Add the time now, or leave it for the group to decide later.</p><div className="time-input-row"><label>Hour<select value={hour} onChange={(event) => setHour(event.target.value)}>{Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0')).map((value) => <option key={value}>{value}</option>)}</select></label><span>:</span><label>Minute<select value={minute} onChange={(event) => setMinute(event.target.value)}>{['00', '15', '30', '45'].map((value) => <option key={value}>{value}</option>)}</select></label><div className="period-switch" role="group" aria-label="AM or PM"><button className={period === 'AM' ? 'active' : ''} onClick={() => setPeriod('AM')}>AM</button><button className={period === 'PM' ? 'active' : ''} onClick={() => setPeriod('PM')}>PM</button></div></div><div className="dialog-actions"><button className="button quiet" onClick={() => { setTime(''); setTimeDialog(false) }}>Leave undecided</button><button className="button primary" onClick={() => { setTime(`${hour}:${minute} ${period}`); setTimeDialog(false) }}>Use this time</button></div></section></div>}
    {confirmDialog && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmDialog(false) }}><section className="option-dialog" role="dialog" aria-modal="true" aria-labelledby="final-confirm-title"><button className="dialog-close" aria-label="Close dialog" onClick={() => setConfirmDialog(false)}>×</button><span className="eyebrow">ONE LAST LOOK</span><h2 id="final-confirm-title">Finalize this plan?</h2><div className="final-preview"><strong>{date ? formatDate(date) : 'Choose a date'}</strong>{option && <span>{option.title}</span>}{time && <span>{time}</span>}</div><p className="dialog-intro">This creates the shared event page. You can still edit its location and time there.</p><div className="dialog-actions"><button className="button outline" onClick={() => setConfirmDialog(false)}>Keep planning</button><button className="button primary" disabled={busy} onClick={() => void finalize()}>{busy ? 'Finalizing…' : 'Confirm plan'} <span>→</span></button></div></section></div>}
  </>
}
