# Create a plan and respond to an invitation

This document describes the first TaraPlano implementation slices: planning setup, invitations, availability, and idea voting. The finalized checklist and shared cost features are later steps.

## Create a plan

1. The organizer enters a plan title and an optional note.
2. They choose either a flexible date poll or one confirmed date.
3. A poll uses an open calendar where members can vote for any future dates. The organizer may set a reply deadline.
4. TaraPlano creates a private invite link. The organizer copies and sends it to the group.

## Respond to an invitation

1. The invitee opens a read-only preview showing the organizer, plan note, date choice, and current availability counts.
2. They sign in with the local demo sign-in, then choose **Join this plan** or **Can’t make it**.
3. When they join a date poll, they can select every future date they are available on the shared calendar. They can change those selections until the reply deadline, if one was set.
4. The plan shows how many people have replied and how many people are free on each date.

## Compare plan ideas

1. Joined members can add an idea with a short description, location, and optional estimated cost per person.
2. Members can cast one vote and change or clear it while voting is open.
3. The option creator or organizer can edit or remove an idea. Removing an idea also removes votes for it.
4. The group sees vote totals, reply progress, and each idea’s details before choosing what to do.

## Recovery behavior

| Situation | Expected response |
| --- | --- |
| An invitation link is invalid or unavailable | Show a clear message asking the invitee to request a fresh link. |
| Someone opens an invite while signed out | Keep the invite link, ask them to sign in, then return them to the invite. |
| A participant changes their mind | Reopen the same invite link and choose the other response. |
| No date works for everyone | Members can vote for additional dates directly on the shared calendar. |
| Some participants have not replied | Show the availability reply count beside the total number of joined people. The organizer can share the invite link again. |
| Someone wants to change a choice | Let them replace or clear their vote while the reply deadline is still open. |
| The reply deadline has passed | Block availability edits. When the organizer adds new dates, require a new reply deadline to reopen the poll. |
| A request fails | Show the API’s actionable error in a temporary notice; keep the current page and entered form data in place. |

## Current prototype limits

- Users and plans are held in backend memory and reset when the API process restarts.
- Sign-in is a local prototype and does not authenticate or verify email ownership.
- Invite links are bearer links: anyone who has one can preview and respond to that plan.
- Email delivery, notifications, file uploads, date finalization, checklist items, and payment tracking are not part of this slice.
- When proof photos are added on a later page, a failed upload should leave the payment status unchanged and offer retry or remove; it should never imply that the group received or verified the payment.
