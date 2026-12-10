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
  viewerResponse?: 'joined' | 'declined' | 'pending'
  availabilityCounts: { date: string; count: number }[]
  myAvailability?: string[]
}
