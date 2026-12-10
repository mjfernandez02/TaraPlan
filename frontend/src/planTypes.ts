export type User = { id: string; displayName: string; email: string }
export type PlanOption = {
  id: string
  title: string
  description: string
  location: string
  estimatedCostPerPerson?: number
  createdById: string
  createdByName: string
  voteCount: number
  myVote: boolean
}
export type PlanNeed = { id: string; title: string; details: string; responsibleId?: string; responsibleName?: string; status: 'needed' | 'offered' | 'covered'; createdById: string; createdByName: string }
export type PlanCost = { id: string; title: string; amount: number; responsibleId?: string; responsibleName?: string; status: 'planned' | 'paid'; createdById: string; createdByName: string }
export type Contribution = { userId: string; displayName: string; status: 'unmarked' | 'marked_paid'; proofImageName?: string; updatedAt: string }
export type Plan = {
  id: string
  title: string
  note: string
  dateMode: 'poll' | 'fixed'
  dates: string[]
  fixedDate?: string
  votingDeadline?: string
  createdAt: string
  ownerId: string
  ownerName: string
  inviteToken?: string
  joinedCount: number
  availabilityReplyCount: number
  optionVoteReplyCount: number
  options: PlanOption[]
  members: { id: string; displayName: string }[]
  finalizedAt?: string
  finalDate?: string
  finalOptionId?: string
  eventTime?: string
  eventLocation?: string
  selectedOption?: PlanOption
  needs: PlanNeed[]
  costs: PlanCost[]
  contributions: Contribution[]
  viewerResponse?: 'joined' | 'declined' | 'pending'
  availabilityCounts: { date: string; count: number }[]
  myAvailability?: string[]
}
