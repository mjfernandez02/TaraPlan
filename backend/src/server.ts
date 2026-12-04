import { randomBytes, randomUUID } from 'node:crypto'
import Fastify, { type FastifyRequest } from 'fastify'

type User = { id: string; displayName: string; email: string }
type Group = { id: string; name: string; currency: string; inviteCode: string; ownerId: string; memberIds: string[]; createdAt: string }
type Expense = { id: string; groupId: string; note: string; amountCentavos: number; paidBy: string; createdAt: string; shares: { userId: string; amountCentavos: number }[] }

const app = Fastify({ logger: true, bodyLimit: 64 * 1024 })
const users = new Map<string, User>()
const emailIndex = new Map<string, string>()
const groups = new Map<string, Group>()
const expenses: Expense[] = []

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

app.get('/health', async () => ({ status: 'ok', service: 'ambagan-api' }))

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
