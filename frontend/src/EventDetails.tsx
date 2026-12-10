import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import type { Contribution, Plan, PlanCost, PlanNeed, User } from './planTypes'

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'
type Dialog = 'event' | 'event-delete' | 'need-add' | 'need-edit' | 'need-delete' | 'cost-add' | 'cost-edit' | 'cost-delete' | 'payment' | 'proof' | null

async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'Could not save this update. Please try again.')
  return data as T
}
const eventDate = (date?: string) => date ? new Intl.DateTimeFormat('en-PH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)) : 'Date to be confirmed'
const php = (amount: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(amount)
function toDataUrl(file: File) { return new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the selected photo.')); reader.onerror = () => reject(new Error('Could not read the selected photo.')); reader.readAsDataURL(file) }) }

export default function EventDetails({ plan, user, onPlanChange, onBack, onDelete, notify }: { plan: Plan; user: User; onPlanChange: (plan: Plan) => void; onBack: () => void; onDelete: () => void; notify: (message: string) => void }) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const [need, setNeed] = useState<PlanNeed | null>(null)
  const [cost, setCost] = useState<PlanCost | null>(null)
  const [contribution, setContribution] = useState<Contribution | null>(null)
  const [contributionStatus, setContributionStatus] = useState<'unmarked' | 'marked_paid'>('unmarked')
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [removeProof, setRemoveProof] = useState(false)
  const [previewUrl, setPreviewUrl] = useState('')
  const [proofView, setProofView] = useState<{ dataUrl: string; name?: string } | null>(null)
  const [eventTime, setEventTime] = useState(plan.eventTime ?? '')
  const [eventLocation, setEventLocation] = useState(plan.eventLocation ?? '')
  const [busy, setBusy] = useState(false)

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  const totalCost = plan.costs.reduce((sum, item) => sum + item.amount, 0)
  const memberCount = Math.max(1, plan.members.length)
  const perPerson = totalCost / memberCount
  const paidCount = plan.contributions.filter((item) => item.status === 'marked_paid').length
  const progress = Math.min(100, Math.round((paidCount / memberCount) * 100))
  const selectedOption = plan.options.find((item) => item.id === plan.finalOptionId)

  function applyPlan(result: { plan: Plan }, message: string) { onPlanChange(result.plan); setDialog(null); notify(message) }
  function openNeed(next: Dialog, item?: PlanNeed) { setNeed(item ?? null); setDialog(next) }
  function openCost(next: Dialog, item?: PlanCost) { setCost(item ?? null); setDialog(next) }
  function openPayment(item: Contribution) { setContribution(item); setContributionStatus(item.status); setProofFile(null); setRemoveProof(false); setPreviewUrl(''); setDialog('payment') }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true)
    const form = new FormData(event.currentTarget)
    try { const result = await send<{ plan: Plan }>(`/plans/${plan.id}/event/edit`, { userId: user.id, eventTime, eventLocation: form.get('eventLocation') }); applyPlan(result, 'Event details updated.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not update event details.') }
    finally { setBusy(false) }
  }

  async function deleteEvent() {
    setBusy(true)
    try {
      await send<{ deleted: boolean }>(`/plans/${plan.id}/delete`, { userId: user.id })
      setDialog(null)
      onDelete()
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not delete this event. Please try again.') }
    finally { setBusy(false) }
  }

  async function saveNeed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    const payload = { userId: user.id, title: form.get('title'), details: form.get('details'), responsibleId: form.get('responsibleId'), status: form.get('status') }
    const path = dialog === 'need-edit' && need ? `/plans/${plan.id}/needs/${need.id}/edit` : `/plans/${plan.id}/needs`
    setBusy(true)
    try { const result = await send<{ plan: Plan }>(path, payload); applyPlan(result, dialog === 'need-edit' ? 'Checklist item updated.' : 'Checklist item added.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not save the checklist item.') }
    finally { setBusy(false) }
  }

  async function deleteNeed() {
    if (!need) return
    setBusy(true)
    try { const result = await send<{ plan: Plan }>(`/plans/${plan.id}/needs/${need.id}/delete`, { userId: user.id }); applyPlan(result, 'Checklist item removed.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not remove this checklist item.') }
    finally { setBusy(false) }
  }

  async function saveCost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    const payload = { userId: user.id, title: form.get('title'), amount: Number(form.get('amount')), responsibleId: form.get('responsibleId'), status: form.get('status') }
    const path = dialog === 'cost-edit' && cost ? `/plans/${plan.id}/costs/${cost.id}/edit` : `/plans/${plan.id}/costs`
    setBusy(true)
    try { const result = await send<{ plan: Plan }>(path, payload); applyPlan(result, dialog === 'cost-edit' ? 'Shared cost updated.' : 'Shared cost added.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not save this cost.') }
    finally { setBusy(false) }
  }

  async function deleteCost() {
    if (!cost) return
    setBusy(true)
    try { const result = await send<{ plan: Plan }>(`/plans/${plan.id}/costs/${cost.id}/delete`, { userId: user.id }); applyPlan(result, 'Shared cost removed.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not remove this cost.') }
    finally { setBusy(false) }
  }

  async function chooseProof(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { notify('Choose a PNG, JPEG, or WebP photo.'); event.target.value = ''; return }
    if (file.size > 2 * 1024 * 1024) { notify('Keep proof photos under 2 MB. Your payment status has not changed.'); event.target.value = ''; return }
    setProofFile(file); setRemoveProof(false); setPreviewUrl(URL.createObjectURL(file))
  }

  async function saveContribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!contribution) return
    setBusy(true)
    try {
      const proofDataUrl = proofFile ? await toDataUrl(proofFile) : removeProof ? null : undefined
      const result = await send<{ plan: Plan }>(`/plans/${plan.id}/contribution`, { userId: user.id, status: contributionStatus, proofDataUrl, proofImageName: proofFile?.name })
      applyPlan(result, contributionStatus === 'marked_paid' ? 'Your payment update is shared with the group.' : 'Your payment status is now unmarked.')
      setProofFile(null); setPreviewUrl('')
    } catch (error) { notify(error instanceof Error ? error.message : 'Upload failed. Your payment status was not changed. You can retry.') }
    finally { setBusy(false) }
  }

  async function viewProof(item: Contribution) {
    setBusy(true)
    try {
      const response = await fetch(`${API}/plans/${plan.id}/contributions/${item.userId}/proof?viewerId=${encodeURIComponent(user.id)}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error ?? 'Could not open the proof photo.')
      setProofView(data as { dataUrl: string; name?: string })
      setDialog('proof')
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not open the proof photo.') }
    finally { setBusy(false) }
  }

  const mayManage = (creatorId: string) => creatorId === user.id || plan.ownerId === user.id
  const eventDateText = eventDate(plan.finalDate)

  return <section className="event-page">
    <div className="event-toolbar"><button className="back" onClick={onBack}>← My plans</button><span className="eyebrow">CONFIRMED PLAN · {eventDateText.toUpperCase()}</span></div>
    <header className="event-hero"><div><span className="eyebrow">THE DAY IS SET</span><h1>{plan.title}</h1>{selectedOption && <h2>{selectedOption.title}</h2>}<div className="event-facts"><span>▣ {eventDateText}</span>{plan.eventTime && <span>◷ {plan.eventTime}</span>}{plan.eventLocation && <span>⌖ {plan.eventLocation}</span>}</div>{selectedOption?.description && <p>{selectedOption.description}</p>}</div>{plan.ownerId === user.id && <div className="event-owner-actions"><button className="button primary" onClick={() => { setEventTime(plan.eventTime ?? ''); setEventLocation(plan.eventLocation ?? ''); setDialog('event') }}>Edit event details</button><button className="event-delete-button" onClick={() => setDialog('event-delete')}><MenuTrashIcon />Delete event</button></div>}</header>

    <section className="event-section"><div className="event-section-heading"><div><span className="eyebrow">01 / GET READY</span><h2>What should we bring or take care of?</h2></div><button className="button outline" onClick={() => openNeed('need-add')}>＋ Add a checklist item</button></div>{plan.needs.length ? <div className="event-list">{plan.needs.map((item) => <article className="event-row" key={item.id}><div className="event-row-main"><strong>{item.title}</strong>{item.details && <p>{item.details}</p>}<small>{item.responsibleName ? `For ${item.responsibleName}` : `Added by ${item.createdByName}`}</small></div><span className={`status-pill status-${item.status}`}>{item.status === 'offered' ? 'Offered' : item.status === 'covered' ? 'Covered' : 'Needed'}</span>{mayManage(item.createdById) && <div className="row-actions"><button onClick={() => openNeed('need-edit', item)}>Edit</button><button className="delete-link" onClick={() => openNeed('need-delete', item)}>Delete</button></div>}</article>)}</div> : <div className="event-empty"><strong>Nothing on the checklist yet.</strong><span>Add a need, assign a person, and keep its status up to date.</span></div>}</section>

    <section className="event-section"><div className="event-section-heading"><div><span className="eyebrow">02 / SHARED COSTS</span><h2>What needs to be paid?</h2></div><button className="button outline" onClick={() => openCost('cost-add')}>＋ Add a cost</button></div>{plan.costs.length ? <div className="cost-table"><div className="cost-table-head"><span>WHAT FOR</span><span>AMOUNT</span><span>PERSON RESPONSIBLE</span><span>STATUS</span><span /></div>{plan.costs.map((item) => <div className="cost-row" key={item.id}><strong>{item.title}<small>Added by {item.createdByName}</small></strong><b>{php(item.amount)}</b><span>{item.responsibleName ?? 'Unassigned'}</span><span className={`status-pill cost-${item.status}`}>{item.status === 'paid' ? 'Paid' : 'Not paid'}</span>{mayManage(item.createdById) && <div className="row-actions"><button onClick={() => openCost('cost-edit', item)}>Edit</button><button className="delete-link" onClick={() => openCost('cost-delete', item)}>Delete</button></div>}</div>)}</div> : <div className="event-empty"><strong>No shared costs added.</strong><span>Add each cost separately and assign someone to handle it.</span></div>}</section>

    <section className="budget-panel"><div className="budget-summary"><div><span className="eyebrow">GROUP CONTRIBUTIONS · {paidCount} / {memberCount} MARKED PAID</span><h2>{php(totalCost)} <small>total planned costs</small></h2><p>{php(perPerson)} per person · divided among {memberCount} {memberCount === 1 ? 'person' : 'people'}</p></div><div className="progress-copy"><strong>{progress}%</strong><span>of the group marked paid</span></div></div><div className="budget-track"><div style={{ width: `${progress}%` }} /></div><p className="budget-note">TaraPlan only records your group’s updates. It does not collect, transfer, or verify money.</p>
      <div className="contribution-list"><div className="contribution-heading"><span>PERSON</span><span>SHARE</span><span>STATUS</span><span>PROOF PHOTO</span><span /></div>{plan.contributions.map((item) => <div className="contribution-row" key={item.userId}><strong>{item.displayName}{item.userId === user.id ? ' (you)' : ''}</strong><span>{php(perPerson)}</span><span className={`status-pill ${item.status === 'marked_paid' ? 'status-covered' : 'status-needed'}`}>{item.status === 'marked_paid' ? 'Marked paid' : 'Not marked paid'}</span><span>{item.proofImageName ? <button className="proof-link" disabled={busy} onClick={() => void viewProof(item)}>View proof</button> : <small>No photo added</small>}</span><span>{item.userId === user.id && <button className="row-edit" onClick={() => openPayment(item)}>Update mine</button>}</span></div>)}</div>
    </section>

    {dialog && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDialog(null) }}><section className="option-dialog event-dialog" role="dialog" aria-modal="true" aria-labelledby="event-dialog-title"><button className="dialog-close" aria-label="Close dialog" onClick={() => !busy && setDialog(null)}>×</button>
      {dialog === 'event' && <><span className="eyebrow">CONFIRMED PLAN</span><h2 id="event-dialog-title">Edit event details</h2><form className="option-form" onSubmit={saveEvent}><label>Meet-up location<input name="eventLocation" maxLength={160} defaultValue={eventLocation} placeholder="e.g. Coron Bay port" /></label><TimePicker value={eventTime} onChange={setEventTime} /><button className="button primary full" disabled={busy}>{busy ? 'Saving…' : 'Save event details'} <span>→</span></button></form></>}
      {dialog === 'event-delete' && <><span className="eyebrow">PERMANENT EVENT REMOVAL</span><h2 id="event-dialog-title">Delete this event and everything in it?</h2><p className="dialog-intro">This permanently removes the plan, invite link, dates, votes, checklist, shared costs, member updates, and proof photos for everyone. There’s no undo.</p><div className="dialog-actions"><button className="button outline" disabled={busy} onClick={() => setDialog(null)}>Keep event</button><button className="button remove-option" disabled={busy} onClick={() => void deleteEvent()}>{busy ? 'Deleting everything…' : 'Delete everything'}</button></div></>}
      {(dialog === 'need-add' || dialog === 'need-edit') && <><span className="eyebrow">CHECKLIST ITEM</span><h2 id="event-dialog-title">{dialog === 'need-add' ? 'Add a need' : 'Edit checklist item'}</h2><form className="option-form" onSubmit={saveNeed}><label>Item name<input name="title" required minLength={2} maxLength={100} defaultValue={need?.title ?? ''} placeholder="e.g. Cooler and ice" /></label><label>Details <span>Optional</span><textarea name="details" maxLength={300} rows={2} defaultValue={need?.details ?? ''} placeholder="Add useful details or a quantity" /></label><label>Person responsible<select name="responsibleId" defaultValue={need?.responsibleId ?? ''}><option value="">Choose a group member (optional)</option>{plan.members.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select></label><label>Status<select name="status" defaultValue={need?.status ?? 'needed'}><option value="needed">Needed</option><option value="offered">Offered</option><option value="covered">Covered</option></select></label><button className="button primary full" disabled={busy}>{busy ? 'Saving…' : dialog === 'need-add' ? 'Add to checklist' : 'Save changes'} <span>→</span></button></form></>}
      {dialog === 'need-delete' && need && <><span className="eyebrow">REMOVE CHECKLIST ITEM</span><h2 id="event-dialog-title">Delete “{need.title}”?</h2><p className="dialog-intro">The item and its assigned person will be removed from this event.</p><div className="dialog-actions"><button className="button outline" onClick={() => setDialog(null)}>Keep item</button><button className="button remove-option" disabled={busy} onClick={() => void deleteNeed()}>{busy ? 'Deleting…' : 'Delete item'}</button></div></>}
      {(dialog === 'cost-add' || dialog === 'cost-edit') && <><span className="eyebrow">SHARED COST</span><h2 id="event-dialog-title">{dialog === 'cost-add' ? 'Add a cost' : 'Edit cost'}</h2><form className="option-form" onSubmit={saveCost}><label>What needs to be paid?<input name="title" required minLength={2} maxLength={100} defaultValue={cost?.title ?? ''} placeholder="e.g. Boat rental" /></label><label>Total cost (PHP)<input name="amount" type="number" min="0" step="0.01" required defaultValue={cost?.amount ?? ''} placeholder="0.00" /></label><label>Person responsible<select name="responsibleId" defaultValue={cost?.responsibleId ?? ''}><option value="">Choose a group member (optional)</option>{plan.members.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select></label><label>Cost status<select name="status" defaultValue={cost?.status ?? 'planned'}><option value="planned">Not paid</option><option value="paid">Paid</option></select></label><button className="button primary full" disabled={busy}>{busy ? 'Saving…' : dialog === 'cost-add' ? 'Add shared cost' : 'Save changes'} <span>→</span></button></form></>}
      {dialog === 'cost-delete' && cost && <><span className="eyebrow">REMOVE SHARED COST</span><h2 id="event-dialog-title">Delete “{cost.title}”?</h2><p className="dialog-intro">The total and each person’s suggested share will update.</p><div className="dialog-actions"><button className="button outline" onClick={() => setDialog(null)}>Keep cost</button><button className="button remove-option" disabled={busy} onClick={() => void deleteCost()}>{busy ? 'Deleting…' : 'Delete cost'}</button></div></>}
      {dialog === 'payment' && contribution && <><span className="eyebrow">YOUR GROUP CONTRIBUTION</span><h2 id="event-dialog-title">Update your payment</h2><p className="dialog-intro">Your suggested share is {php(perPerson)}. Your group can see this status and photo; TaraPlan does not verify transfers.</p><form className="option-form" onSubmit={saveContribution}><label>Payment status<select value={contributionStatus} onChange={(event) => setContributionStatus(event.target.value as 'unmarked' | 'marked_paid')}><option value="unmarked">Not marked paid</option><option value="marked_paid">Marked paid</option></select></label><label>Proof photo <span>Optional</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void chooseProof(event)} /></label>{previewUrl && <img className="proof-preview" src={previewUrl} alt="Selected payment proof preview" />}{!previewUrl && contribution.proofImageName && !removeProof && <div className="existing-proof"><span>{contribution.proofImageName}</span><button type="button" onClick={() => setRemoveProof(true)}>Remove photo</button></div>}{removeProof && <p className="soft-warning">The current proof photo will be removed when you save.</p>}<p className="field-help">PNG, JPEG, or WebP · up to 2 MB. If upload fails, your current status stays unchanged and you can retry.</p><button className="button primary full" disabled={busy}>{busy ? 'Saving update…' : 'Save payment update'} <span>→</span></button></form></>}
      {dialog === 'proof' && proofView && <><span className="eyebrow">PAYMENT UPDATE · {proofView.name ?? 'PROOF PHOTO'}</span><h2 id="event-dialog-title">Payment proof</h2><img className="proof-view" src={proofView.dataUrl} alt="Proof photo shared by a group member" /><p className="dialog-intro">This photo was shared by a group member. TaraPlan does not verify payments.</p></>}
    </section></div>}
  </section>
}

function TimePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const match = value.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  const [hour, setHour] = useState(match?.[1] ?? '08')
  const [minute, setMinute] = useState(match?.[2] ?? '00')
  const [period, setPeriod] = useState(match?.[3]?.toUpperCase() ?? 'AM')
  return <div className="time-picker"><span>Meet-up time <small>Optional</small></span><div className="time-input-row"><label>Hour<select value={hour} onChange={(event) => { setHour(event.target.value); onChange(`${event.target.value}:${minute} ${period}`) }}>{Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0')).map((item) => <option key={item}>{item}</option>)}</select></label><span>:</span><label>Minute<select value={minute} onChange={(event) => { setMinute(event.target.value); onChange(`${hour}:${event.target.value} ${period}`) }}>{['00', '15', '30', '45'].map((item) => <option key={item}>{item}</option>)}</select></label><div className="period-switch"><button type="button" className={period === 'AM' ? 'active' : ''} onClick={() => { setPeriod('AM'); onChange(`${hour}:${minute} AM`) }}>AM</button><button type="button" className={period === 'PM' ? 'active' : ''} onClick={() => { setPeriod('PM'); onChange(`${hour}:${minute} PM`) }}>PM</button></div></div>{value && <button type="button" className="clear-time" onClick={() => onChange('')}>Clear time</button>}</div>
}

function MenuTrashIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></svg> }
