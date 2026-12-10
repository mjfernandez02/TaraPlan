import { randomBytes, randomUUID } from 'node:crypto'
import Fastify, { type FastifyRequest } from 'fastify'

type User = { id: string; displayName: string; email: string }
type Group = { id: string; name: string; currency: string; inviteCode: string; ownerId: string; memberIds: string[]; createdAt: string }
type Expense = { id: string; groupId: string; note: string; amountCentavos: number; paidBy: string; createdAt: string; shares: { userId: string; amountCentavos: number }[] }
type PlanResponse = 'joined' | 'declined'
type PlanOption = { id: string; title: string; description: string; location: string; estimatedCostPerPerson?: number; createdById: string; createdAt: string }
type Plan = {
  id: string
  title: string
  note: string
  dateMode: 'poll' | 'fixed'
  dates: string[]
  fixedDate?: string
  votingDeadline?: string
  createdAt: string
  ownerId: string
  inviteToken: string
  memberIds: string[]
  responses: Map<string, PlanResponse>
  availability: Map<string, Set<string>>
  options: PlanOption[]
  optionVotes: Map<string, string>
}

const app = Fastify({ logger: true, bodyLimit: 64 * 1024 })
const users = new Map<string, User>()
const emailIndex = new Map<string, string>()
const groups = new Map<string, Group>()
const expenses: Expense[] = []
const plans = new Map<string, Plan>()

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function publicPlan(plan: Plan, viewerId?: string, includeInviteToken = false) {
  return {
    id: plan.id,
    title: plan.title,
    note: plan.note,
    dateMode: plan.dateMode,
    dates: plan.dateMode === 'poll' ? plan.dates : [],
    fixedDate: plan.fixedDate,
    votingDeadline: plan.votingDeadline,
    createdAt: plan.createdAt,
    ownerId: plan.ownerId,
    ownerName: users.get(plan.ownerId)?.displayName ?? 'Plan organizer',
    joinedCount: plan.memberIds.length,
    availabilityReplyCount: plan.availability.size,
    optionVoteReplyCount: plan.optionVotes.size,
    options: plan.options.map((option) => ({ ...option, createdByName: users.get(option.createdById)?.displayName ?? 'Group member', voteCount: [...plan.optionVotes.values()].filter((optionId) => optionId === option.id).length, myVote: viewerId ? plan.optionVotes.get(viewerId) === option.id : false })),
    inviteToken: includeInviteToken ? plan.inviteToken : undefined,
    viewerResponse: viewerId ? plan.responses.get(viewerId) ?? (plan.memberIds.includes(viewerId) ? 'joined' : 'pending') : undefined,
    availabilityCounts: plan.dates.map((date) => ({ date, count: [...plan.availability.values()].filter((dates) => dates.has(date)).length })),
    myAvailability: viewerId ? [...(plan.availability.get(viewerId) ?? [])] : undefined,
  }
}

function validDateList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 20 && value.every(validDate) && new Set(value).size === value.length
}

app.addHook('onRequest', async (request, reply) => {
  reply.header('Access-Control-Allow-Origin', request.headers.origin ?? '*')
  reply.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  reply.header('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key')
  reply.header('Vary', 'Origin')
  if (request.method === 'OPTIONS') { reply.code(204).send(); return }
})

function bodyOf<T>(request: FastifyRequest): T { return request.body as T }
function getUser(userId: unknown): User | undefined { return typeof userId === 'string' ? users.get(userId) : undefined }
function groupMembers(group: Group) { return group.memberIds.map((id) => users.get(id)).filter((user): user is User => Boolean(user)) }
function publicGroup(group: Group) { return { id: group.id, name: group.name, currency: group.currency, inviteCode: group.inviteCode, members: groupMembers(group), expenseCount: expenses.filter((expense) => expense.groupId === group.id).length } }
function hasMember(group: Group, userId: string) { return group.memberIds.includes(userId) }
function groupForUser(groupId: string, userId: string) {
  const group = groups.get(groupId)
  if (!group) return { error: 'Group not found.', status: 404 as const }
  if (!hasMember(group, userId)) return { error: 'You are not a member of this group.', status: 403 as const }
  return { group }
}

app.get('/health', async () => ({ status: 'ok', service: 'taraplan-api' }))

// Local prototype identity only; replace with a managed auth provider before deployment.
app.post('/dev/sign-in', async (request, reply) => {
  const body = bodyOf<{ displayName?: unknown; email?: unknown }>(request)
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (displayName.length < 2 || displayName.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply.code(400).send({ error: 'Enter a name and a valid email address.' })
  let user = users.get(emailIndex.get(email) ?? '')
  if (!user) {
    user = { id: randomUUID(), displayName, email }
    users.set(user.id, user)
    emailIndex.set(email, user.id)
  } else {
    user.displayName = displayName
  }
  return { user }
})

app.post('/plans', async (request, reply) => {
  const body = bodyOf<{ userId?: unknown; title?: unknown; note?: unknown; dateMode?: unknown; dates?: unknown; fixedDate?: unknown; votingDeadline?: unknown }>(request)
  const user = getUser(body.userId)
  if (!user) return reply.code(401).send({ error: 'Sign in before creating a plan.' })
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  if (title.length < 3 || title.length > 100) return reply.code(400).send({ error: 'Plan titles must be between 3 and 100 characters.' })
  if (note.length > 500) return reply.code(400).send({ error: 'Keep the group note under 500 characters.' })
  if (body.dateMode !== 'poll' && body.dateMode !== 'fixed') return reply.code(400).send({ error: 'Choose a date poll or a fixed date.' })
  if (body.dateMode === 'poll' && !validDateList(body.dates)) return reply.code(400).send({ error: 'Add at least one valid date option.' })
  if (body.dateMode === 'fixed' && !validDate(body.fixedDate)) return reply.code(400).send({ error: 'Choose a valid event date.' })
  if (body.votingDeadline !== undefined && body.votingDeadline !== '' && !validDate(body.votingDeadline)) return reply.code(400).send({ error: 'Choose a valid voting deadline or leave it empty.' })
  if (validDate(body.votingDeadline) && body.votingDeadline < new Date().toISOString().slice(0, 10)) return reply.code(400).send({ error: 'The voting deadline must be today or later.' })

  const plan: Plan = {
    id: randomUUID(),
    title,
    note,
    dateMode: body.dateMode,
    dates: body.dateMode === 'poll' ? [...new Set(body.dates as string[])] : [],
    ...(body.dateMode === 'fixed' ? { fixedDate: body.fixedDate as string } : {}),
    ...(validDate(body.votingDeadline) ? { votingDeadline: body.votingDeadline } : {}),
    createdAt: new Date().toISOString(),
    ownerId: user.id,
    inviteToken: randomBytes(18).toString('base64url'),
    memberIds: [user.id],
    responses: new Map([[user.id, 'joined']]),
    availability: new Map(),
    options: [],
    optionVotes: new Map(),
  }
  plans.set(plan.id, plan)
  return reply.code(201).send({ plan: publicPlan(plan, user.id, true) })
})

app.get('/plans', async (request, reply) => {
  const { userId } = request.query as { userId?: string }
  if (!getUser(userId)) return reply.code(401).send({ error: 'Sign in to view your plans.' })
  const list = [...plans.values()]
    .filter((plan) => plan.memberIds.includes(userId!))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((plan) => publicPlan(plan, userId, true))
  return { plans: list }
})

app.get('/plans/:planId', async (request, reply) => {
  const { planId } = request.params as { planId: string }
  const { userId } = request.query as { userId?: string }
  const plan = plans.get(planId)
  if (!plan) return reply.code(404).send({ error: 'Plan not found.' })
  if (!getUser(userId)) return reply.code(401).send({ error: 'Sign in to view this plan.' })
  if (!plan.memberIds.includes(userId!)) return reply.code(403).send({ error: 'Join this plan to see its details.' })
  return { plan: publicPlan(plan, userId, true) }
})

app.get('/invites/:token', async (request, reply) => {
  const { token } = request.params as { token: string }
  const { userId } = request.query as { userId?: string }
  const plan = [...plans.values()].find((item) => item.inviteToken === token)
  if (!plan) return reply.code(404).send({ error: 'This invite link is unavailable. Ask the organizer for a new link.' })
  const { inviteToken: _inviteToken, myAvailability: _myAvailability, ...preview } = publicPlan(plan, getUser(userId)?.id)
  return { plan: preview }
})

app.post('/invites/:token/respond', async (request, reply) => {
  const { token } = request.params as { token: string }
  const body = bodyOf<{ userId?: unknown; response?: unknown }>(request)
  const user = getUser(body.userId)
  if (!user) return reply.code(401).send({ error: 'Sign in before responding to this invitation.' })
  if (body.response !== 'joined' && body.response !== 'declined') return reply.code(400).send({ error: 'Choose whether to join or decline this invitation.' })
  const plan = [...plans.values()].find((item) => item.inviteToken === token)
  if (!plan) return reply.code(404).send({ error: 'This invite link is unavailable. Ask the organizer for a new link.' })
  if (user.id === plan.ownerId && body.response === 'declined') return reply.code(400).send({ error: 'The organizer cannot decline their own plan.' })
  plan.responses.set(user.id, body.response)
  if (body.response === 'joined' && !plan.memberIds.includes(user.id)) plan.memberIds.push(user.id)
  if (body.response === 'declined') {
    plan.memberIds = plan.memberIds.filter((memberId) => memberId !== user.id)
    plan.availability.delete(user.id)
    plan.optionVotes.delete(user.id)
  }
  return { plan: publicPlan(plan, user.id, true) }
})

app.post('/plans/:planId/options', async (request, reply) => {
  const { planId } = request.params as { planId: string }
  const body = bodyOf<{ userId?: unknown; title?: unknown; description?: unknown; location?: unknown; estimatedCostPerPerson?: unknown }>(request)
  const user = getUser(body.userId)
  const plan = plans.get(planId)
  if (!user) return reply.code(401).send({ error: 'Sign in before adding a plan option.' })
  if (!plan) return reply.code(404).send({ error: 'Plan not found.' })
  if (!plan.memberIds.includes(user.id)) return reply.code(403).send({ error: 'Join the plan before adding an option.' })
  if (plan.votingDeadline && plan.votingDeadline < new Date().toISOString().slice(0, 10)) return reply.code(409).send({ error: 'Option voting has closed. Ask the organizer to reopen the poll.' })
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const description = typeof body.description === 'string' ? body.description.trim() : ''
  const location = typeof body.location === 'string' ? body.location.trim() : ''
  if (title.length < 2 || title.length > 80) return reply.code(400).send({ error: 'Option names must be between 2 and 80 characters.' })
  if (description.length > 500 || location.length > 120) return reply.code(400).send({ error: 'Keep the option details shorter.' })
  const cost = body.estimatedCostPerPerson
  if (cost !== undefined && cost !== null && cost !== '' && (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0 || cost > 10000000)) return reply.code(400).send({ error: 'Enter a valid estimated cost per person.' })
  const option: PlanOption = { id: randomUUID(), title, description, location, ...(typeof cost === 'number' ? { estimatedCostPerPerson: cost } : {}), createdById: user.id, createdAt: new Date().toISOString() }
  plan.options.push(option)
  return reply.code(201).send({ plan: publicPlan(plan, user.id, true) })
})

app.post('/plans/:planId/options/:optionId/vote', async (request, reply) => {
  const { planId, optionId } = request.params as { planId: string; optionId: string }
  const body = bodyOf<{ userId?: unknown; remove?: unknown }>(request)
  const user = getUser(body.userId)
  const plan = plans.get(planId)
  if (!user) return reply.code(401).send({ error: 'Sign in before voting.' })
  if (!plan) return reply.code(404).send({ error: 'Plan not found.' })
  if (!plan.memberIds.includes(user.id)) return reply.code(403).send({ error: 'Join the plan before voting.' })
  if (!plan.options.some((option) => option.id === optionId)) return reply.code(404).send({ error: 'That option is no longer available.' })
  if (plan.votingDeadline && plan.votingDeadline < new Date().toISOString().slice(0, 10)) return reply.code(409).send({ error: 'Voting has closed. Ask the organizer if the poll can be reopened.' })
  if (body.remove === true && plan.optionVotes.get(user.id) === optionId) plan.optionVotes.delete(user.id)
  else plan.optionVotes.set(user.id, optionId)
  return { plan: publicPlan(plan, user.id, true) }
})

app.post('/plans/:planId/options/:optionId/edit', async (request, reply) => {
  const { planId, optionId } = request.params as { planId: string; optionId: string }
  const body = bodyOf<{ userId?: unknown; title?: unknown; description?: unknown; location?: unknown; estimatedCostPerPerson?: unknown }>(request)
  const user = getUser(body.userId)
  const plan = plans.get(planId)
  if (!user) return reply.code(401).send({ error: 'Sign in before editing this option.' })
  if (!plan) return reply.code(404).send({ error: 'Plan not found.' })
  const option = plan.options.find((item) => item.id === optionId)
  if (!option) return reply.code(404).send({ error: 'That option is no longer available.' })
  if (option.createdById !== user.id && plan.ownerId !== user.id) return reply.code(403).send({ error: 'Only the option creator or organizer can edit it.' })
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const description = typeof body.description === 'string' ? body.description.trim() : ''
  const location = typeof body.location === 'string' ? body.location.trim() : ''
  const cost = body.estimatedCostPerPerson
  if (title.length < 2 || title.length > 80) return reply.code(400).send({ error: 'Option names must be between 2 and 80 characters.' })
  if (description.length > 500 || location.length > 120) return reply.code(400).send({ error: 'Keep the option details shorter.' })
  if (cost !== undefined && cost !== null && cost !== '' && (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0 || cost > 10000000)) return reply.code(400).send({ error: 'Enter a valid estimated cost per person.' })
  option.title = title; option.description = description; option.location = location
  if (typeof cost === 'number') option.estimatedCostPerPerson = cost
  else delete option.estimatedCostPerPerson
  return { plan: publicPlan(plan, user.id, true) }
})

app.post('/plans/:planId/options/:optionId/delete', async (request, reply) => {
  const { planId, optionId } = request.params as { planId: string; optionId: string }
  const body = bodyOf<{ userId?: unknown }>(request)
  const user = getUser(body.userId)
  const plan = plans.get(planId)
  if (!user) return reply.code(401).send({ error: 'Sign in before removing this option.' })
  if (!plan) return reply.code(404).send({ error: 'Plan not found.' })
  const option = plan.options.find((item) => item.id === optionId)
  if (!option) return reply.code(404).send({ error: 'That option is no longer available.' })
  if (option.createdById !== user.id && plan.ownerId !== user.id) return reply.code(403).send({ error: 'Only the option creator or organizer can remove it.' })
  plan.options = plan.options.filter((item) => item.id !== optionId)
  for (const [voterId, votedOptionId] of plan.optionVotes) if (votedOptionId === optionId) plan.optionVotes.delete(voterId)
  return { plan: publicPlan(plan, user.id, true) }
})

app.post('/plans/:planId/availability', async (request, reply) => {
  const { planId } = request.params as { planId: string }
  const body = bodyOf<{ userId?: unknown; dates?: unknown }>(request)
  const user = getUser(body.userId)
  if (!user) return reply.code(401).send({ error: 'Sign in to update your availability.' })
  const plan = plans.get(planId)
  if (!plan) return reply.code(404).send({ error: 'Plan not found.' })
  if (!plan.memberIds.includes(user.id)) return reply.code(403).send({ error: 'Join the plan before sharing your availability.' })
  if (plan.dateMode !== 'poll') return reply.code(400).send({ error: 'This plan uses a fixed date.' })
  if (plan.votingDeadline && plan.votingDeadline < new Date().toISOString().slice(0, 10)) return reply.code(409).send({ error: 'Voting has closed. Ask the organizer if the poll can be reopened.' })
  if (!Array.isArray(body.dates) || body.dates.length > 20 || !body.dates.every(validDate) || body.dates.some((date) => !plan.dates.includes(date))) {
    return reply.code(400).send({ error: 'Choose from the dates currently in this poll.' })
  }
  plan.availability.set(user.id, new Set(body.dates as string[]))
  return { plan: publicPlan(plan, user.id, true) }
})

app.post('/plans/:planId/dates', async (request, reply) => {
  const { planId } = request.params as { planId: string }
  const body = bodyOf<{ userId?: unknown; dates?: unknown; votingDeadline?: unknown }>(request)
  const user = getUser(body.userId)
  if (!user) return reply.code(401).send({ error: 'Sign in before adding dates.' })
  const plan = plans.get(planId)
  if (!plan) return reply.code(404).send({ error: 'Plan not found.' })
  if (plan.ownerId !== user.id) return reply.code(403).send({ error: 'Only the organizer can add date options.' })
  if (plan.dateMode !== 'poll') return reply.code(400).send({ error: 'This plan uses a fixed date.' })
  if (!validDateList(body.dates)) return reply.code(400).send({ error: 'Add at least one valid date option.' })
  if (body.votingDeadline !== undefined && body.votingDeadline !== '' && !validDate(body.votingDeadline)) return reply.code(400).send({ error: 'Choose a valid reply deadline or leave it empty.' })
  if (validDate(body.votingDeadline) && body.votingDeadline < new Date().toISOString().slice(0, 10)) return reply.code(400).send({ error: 'The reply deadline must be today or later.' })
  const pollClosed = Boolean(plan.votingDeadline && plan.votingDeadline < new Date().toISOString().slice(0, 10))
  if (pollClosed && !validDate(body.votingDeadline)) return reply.code(409).send({ error: 'This poll is closed. Add a new reply deadline to reopen date voting.' })
  const added = (body.dates as string[]).filter((date) => !plan.dates.includes(date))
  if (!added.length) return reply.code(409).send({ error: 'Those dates are already in the poll.' })
  if (plan.dates.length + added.length > 20) return reply.code(400).send({ error: 'A date poll can have up to 20 options.' })
  plan.dates.push(...added)
  if (validDate(body.votingDeadline)) plan.votingDeadline = body.votingDeadline
  return { plan: publicPlan(plan, user.id, true) }
})

app.get('/groups', async (request, reply) => {
  const userId = (request.query as { userId?: string }).userId
  if (!getUser(userId)) return reply.code(401).send({ error: 'Sign in to view your groups.' })
  return { groups: [...groups.values()].filter((group) => hasMember(group, userId!)).map(publicGroup).sort((a, b) => a.name.localeCompare(b.name)) }
})

app.post('/groups', async (request, reply) => {
  const body = bodyOf<{ userId?: unknown; name?: unknown; currency?: unknown }>(request)
  const user = getUser(body.userId)
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const currency = typeof body.currency === 'string' ? body.currency : 'PHP'
  if (!user) return reply.code(401).send({ error: 'Sign in before creating a group.' })
  if (name.length < 2 || name.length > 60) return reply.code(400).send({ error: 'Group names must be between 2 and 60 characters.' })
  if (!['PHP', 'USD', 'SGD'].includes(currency)) return reply.code(400).send({ error: 'Choose a supported currency.' })
  const group: Group = { id: randomUUID(), name, currency, inviteCode: randomBytes(4).toString('hex').slice(0, 7).toUpperCase(), ownerId: user.id, memberIds: [user.id], createdAt: new Date().toISOString() }
  groups.set(group.id, group)
  return reply.code(201).send({ group: publicGroup(group) })
})

app.post('/groups/join', async (request, reply) => {
  const body = bodyOf<{ userId?: unknown; inviteCode?: unknown }>(request)
  const user = getUser(body.userId)
  const code = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : ''
  if (!user) return reply.code(401).send({ error: 'Sign in before joining a group.' })
  if (!code) return reply.code(400).send({ error: 'Enter the invite code.' })
  const group = [...groups.values()].find((item) => item.inviteCode === code)
  if (!group) return reply.code(404).send({ error: 'That invite code was not found. Check it and try again.' })
  if (!hasMember(group, user.id)) group.memberIds.push(user.id)
  return { group: publicGroup(group) }
})

app.get('/groups/:groupId/expenses', async (request, reply) => {
  const { groupId } = request.params as { groupId: string }
  const { userId } = request.query as { userId?: string }
  if (!getUser(userId)) return reply.code(401).send({ error: 'Sign in to view expenses.' })
  const access = groupForUser(groupId, userId!)
  if ('error' in access) return reply.code(access.status ?? 500).send({ error: access.error })
  const list = expenses.filter((expense) => expense.groupId === groupId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((expense) => ({ ...expense, paidByName: users.get(expense.paidBy)?.displayName ?? 'Unknown' }))
  return { expenses: list }
})

app.post('/groups/:groupId/expenses', async (request, reply) => {
  const { groupId } = request.params as { groupId: string }
  const body = bodyOf<{ userId?: unknown; paidBy?: unknown; note?: unknown; amount?: unknown }>(request)
  const user = getUser(body.userId)
  if (!user) return reply.code(401).send({ error: 'Sign in before adding an expense.' })
  const access = groupForUser(groupId, user.id)
  if ('error' in access) return reply.code(access.status ?? 500).send({ error: access.error })
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  const amount = typeof body.amount === 'string' || typeof body.amount === 'number' ? Number(body.amount) : NaN
  const amountCentavos = Math.round(amount * 100)
  if (!note || note.length > 100) return reply.code(400).send({ error: 'Add a short description for this expense.' })
  if (!Number.isFinite(amount) || amount <= 0 || amountCentavos <= 0 || amountCentavos > 100_000_000) return reply.code(400).send({ error: 'Enter an amount greater than zero.' })
  const memberIds = [...access.group.memberIds]
  const evenShare = Math.floor(amountCentavos / memberIds.length)
  const extraCentavos = amountCentavos % memberIds.length
  const expense: Expense = {
    id: randomUUID(), groupId, note, amountCentavos, paidBy: user.id, createdAt: new Date().toISOString(),
    shares: memberIds.map((userId, index) => ({ userId, amountCentavos: evenShare + (index < extraCentavos ? 1 : 0) })),
  }
  expenses.push(expense)
  return reply.code(201).send({ expense })
})

app.get('/groups/:groupId/balances', async (request, reply) => {
  const { groupId } = request.params as { groupId: string }
  const { userId } = request.query as { userId?: string }
  if (!getUser(userId)) return reply.code(401).send({ error: 'Sign in to view balances.' })
  const access = groupForUser(groupId, userId!)
  if ('error' in access) return reply.code(access.status ?? 500).send({ error: access.error })
  const nets = new Map(access.group.memberIds.map((id) => [id, 0]))
  for (const expense of expenses.filter((item) => item.groupId === groupId)) {
    nets.set(expense.paidBy, (nets.get(expense.paidBy) ?? 0) + expense.amountCentavos)
    for (const share of expense.shares) nets.set(share.userId, (nets.get(share.userId) ?? 0) - share.amountCentavos)
  }
  const balances = access.group.memberIds.map((id) => ({ userId: id, displayName: users.get(id)?.displayName ?? 'Unknown', net: nets.get(id) ?? 0 }))
  const creditors = balances.filter((item) => item.net > 0).map((item) => ({ ...item }))
  const debtors = balances.filter((item) => item.net < 0).map((item) => ({ ...item }))
  creditors.sort((a, b) => b.net - a.net); debtors.sort((a, b) => a.net - b.net)
  const payments: { from: string; fromName: string; to: string; toName: string; amountCentavos: number }[] = []
  let i = 0; let j = 0
  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i]!
    const debtor = debtors[j]!
    const amountCentavos = Math.min(creditor.net, -debtor.net)
    payments.push({ from: debtor.userId, fromName: debtor.displayName, to: creditor.userId, toName: creditor.displayName, amountCentavos })
    creditor.net -= amountCentavos; debtor.net += amountCentavos
    if (creditor.net === 0) i++
    if (debtor.net === 0) j++
  }
  return { balances, payments }
})

const port = Number(process.env.PORT ?? 3001)
await app.listen({ port, host: '0.0.0.0' })
