import { useMemo, useState, type FormEvent } from 'react'
import type { Plan, PlanOption } from './planTypes'

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'
type Dialog = 'add' | 'edit' | 'details' | 'delete' | null

async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'Could not save that change. Please try again.')
  return data as T
}

export default function OptionVoting({ plan, userId, onPlanChange, notify }: { plan: Plan; userId: string; onPlanChange: (plan: Plan) => void; notify: (message: string) => void }) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const [selected, setSelected] = useState<PlanOption | null>(null)
  const [busy, setBusy] = useState(false)
  const closed = Boolean(plan.votingDeadline && plan.votingDeadline < new Date().toISOString().slice(0, 10))
  const highestVotes = useMemo(() => Math.max(0, ...plan.options.map((option) => option.voteCount)), [plan.options])
  const mayManage = selected ? selected.createdById === userId || plan.ownerId === userId : false

  function open(next: Dialog, option?: PlanOption) { setSelected(option ?? null); setDialog(next) }
  function acceptPlan(result: { plan: Plan }, message: string) { onPlanChange(result.plan); setDialog(null); notify(message) }

  async function vote(option: PlanOption) {
    if (closed || busy) return
    setBusy(true)
    try {
      const result = await send<{ plan: Plan }>(`/plans/${plan.id}/options/${option.id}/vote`, { userId, remove: option.myVote })
      onPlanChange(result.plan); notify(option.myVote ? 'Your vote was removed from that option.' : 'Your vote is saved. You can change it before the deadline.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not save your vote.') }
    finally { setBusy(false) }
  }

  async function saveOption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    const cost = String(form.get('cost') ?? '').trim()
    const payload = { userId, title: form.get('title'), description: form.get('description'), location: form.get('location'), estimatedCostPerPerson: cost ? Number(cost) : undefined }
    const path = dialog === 'edit' && selected ? `/plans/${plan.id}/options/${selected.id}/edit` : `/plans/${plan.id}/options`
    setBusy(true)
    try {
      const result = await send<{ plan: Plan }>(path, payload)
      acceptPlan(result, dialog === 'edit' ? 'Option details updated.' : 'Your idea has been added to the plan.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not save this option.') }
    finally { setBusy(false) }
  }

  async function deleteOption() {
    if (!selected || busy) return
    setBusy(true)
    try { const result = await send<{ plan: Plan }>(`/plans/${plan.id}/options/${selected.id}/delete`, { userId }); acceptPlan(result, 'Option removed from the plan.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not remove this option.') }
    finally { setBusy(false) }
  }

  const money = (amount: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(amount)

  return <>
    <section className="section-card option-section">
      <div className="section-heading">
        <div><span className="eyebrow">02 / PICK THE SHAPE</span><h2>Which plan feels right?</h2></div>
        <div className={`poll-status ${closed ? 'poll-closed' : ''}`}>{closed ? 'Voting closed' : `${plan.optionVoteReplyCount} / ${plan.joinedCount} voted`}{plan.votingDeadline && <span>{closed ? `Closed ${new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${plan.votingDeadline}T00:00:00Z`))}` : `Vote by ${new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${plan.votingDeadline}T00:00:00Z`))}`}</span>}</div>
      </div>
      <p className="section-copy">Choose the idea you like best. You can change your vote while voting is open.</p>
      {plan.options.length ? <div className="option-grid">{plan.options.map((option) => <article className={`option-card ${option.myVote ? 'option-picked' : ''} ${highestVotes > 0 && option.voteCount === highestVotes ? 'option-top' : ''}`} key={option.id}>
        <div className="option-card-head"><span className="eyebrow">IDEA</span><button className="details-button" aria-label={`Details for ${option.title}`} title="See location, estimate, and description" onClick={() => open('details', option)}><span aria-hidden="true">i</span><span>Details</span></button></div>
        <h3>{option.title}</h3>
        {option.description && <p className="option-summary">{option.description}</p>}
        <div className="option-meta">{option.location && <span>⌖ {option.location}</span>}{option.estimatedCostPerPerson !== undefined && <strong>{money(option.estimatedCostPerPerson)} <small>per person</small></strong>}</div>
        <div className="option-card-footer"><span className="vote-total"><span className="vote-dot">{option.voteCount ? '✓' : '•'}</span>{option.voteCount} {option.voteCount === 1 ? 'vote' : 'votes'}</span><button className={`button ${option.myVote ? 'vote-selected' : 'outline'}`} disabled={closed || busy} onClick={() => void vote(option)}>{closed ? 'Voting closed' : option.myVote ? 'Your choice' : plan.options.some((item) => item.myVote) ? 'Change vote' : 'Vote for this'} {option.myVote && <span>✓</span>}</button></div>
      </article>)}</div> : <div className="option-empty"><span>✳</span><strong>What would make this day special?</strong><p>Add a destination, activity, or simple idea for the group to consider.</p></div>}
      {!closed && <button className="button add-option" onClick={() => open('add')}>＋ Add an idea</button>}
      {closed && <p className="option-closed-note">You can still review the ideas. Ask the organizer to reopen replies if the group needs more time.</p>}
    </section>

    {dialog && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null) }}><section className="option-dialog" role="dialog" aria-modal="true" aria-labelledby="option-dialog-title">
      <button className="dialog-close" aria-label="Close dialog" onClick={() => setDialog(null)}>×</button>
      {dialog === 'details' && selected && <><span className="eyebrow">PLAN IDEA · {selected.voteCount} {selected.voteCount === 1 ? 'VOTE' : 'VOTES'}</span><h2 id="option-dialog-title">{selected.title}</h2>{selected.description && <p className="dialog-description">{selected.description}</p>}<div className="detail-rows">{selected.location && <div><span>LOCATION</span><strong>{selected.location}</strong></div>}{selected.estimatedCostPerPerson !== undefined && <div><span>ESTIMATED SHARED COST</span><strong>{money(selected.estimatedCostPerPerson)} per person</strong></div>}<div><span>ADDED BY</span><strong>{selected.createdByName}</strong></div></div>{mayManage && <div className="dialog-actions"><button className="button outline" onClick={() => setDialog('edit')}>Edit idea</button><button className="button remove-option" onClick={() => setDialog('delete')}>Delete idea</button></div>}</>}
      {(dialog === 'add' || dialog === 'edit') && <><span className="eyebrow">{dialog === 'add' ? 'ADD A POSSIBILITY' : 'UPDATE THIS IDEA'}</span><h2 id="option-dialog-title">{dialog === 'add' ? 'Add a plan idea' : 'Edit plan idea'}</h2><p className="dialog-intro">Share enough detail to help the group make a choice.</p><form className="option-form" onSubmit={saveOption}><label>Idea name<input name="title" required minLength={2} maxLength={80} defaultValue={dialog === 'edit' ? selected?.title : ''} placeholder="e.g. Island hop" /></label><label>What is it like? <span>Optional</span><textarea name="description" rows={3} maxLength={500} defaultValue={dialog === 'edit' ? selected?.description : ''} placeholder="A short description of the activity or plan" /></label><label>Location <span>Optional</span><input name="location" maxLength={120} defaultValue={dialog === 'edit' ? selected?.location : ''} placeholder="e.g. Coron Bay, Palawan" /></label><label>Estimated cost per person (PHP) <span>Optional</span><input name="cost" type="number" min="0" max="10000000" step="1" defaultValue={dialog === 'edit' ? selected?.estimatedCostPerPerson : ''} placeholder="e.g. 2300" /></label><button className="button primary full" disabled={busy}>{busy ? 'Saving…' : dialog === 'add' ? 'Add this idea' : 'Save changes'} <span>→</span></button></form></>}
      {dialog === 'delete' && selected && <><span className="eyebrow">REMOVE A PLAN IDEA</span><h2 id="option-dialog-title">Delete “{selected.title}”?</h2><p className="dialog-intro">Its votes will be removed too. The rest of the plan stays as it is.</p><div className="dialog-actions"><button className="button outline" onClick={() => setDialog('details')}>Keep idea</button><button className="button remove-option" disabled={busy} onClick={() => void deleteOption()}>{busy ? 'Deleting…' : 'Delete idea'}</button></div></>}
    </section></div>}
  </>
}
