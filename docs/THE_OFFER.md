# The Offer

A game mode for 6 to 12 players. Nobody starts as the killer. During the night the phones ring, and the Night Manager offers whoever answers a way out, at someone else's expense.

The question is never "who is the impostor?" It is "who picked up the phone, and what did they agree to?"

Status: prototype. Host it from the lobby with **Game Mode → The Offer**.

## Goal

Be in the elevator when its doors close at 6 AM, and have a seat. Everyone wins or loses alone.

## The night

| Time | What happens |
|---|---|
| 12 AM | Everyone starts as an ordinary employee. |
| 2 AM | First elevator stop. |
| 3 AM | The 13th Hour: a 60 second blackout. |
| 4 AM | Second elevator stop. Deals made from now on include safe passage. |
| 6 AM | Last elevator. The doors close at once. |

An hour lasts at least 45 seconds of play. Meetings stop the clock.

## Seats

There are never enough seats for everyone. Jobs power the elevator, and enough power adds one more.

| Players | Seats at the start | At 80% power |
|---|---|---|
| 6–7 | 2 | 3 |
| 8–9 | 3 | 4 |
| 10–11 | 4 | 5 |
| 12 | 5 | 6 |

Finishing a job also lights the room it is in for 60 seconds, but the noise attracts the Night Manager.

## Phones

- Every room has a phone. One rings at a time, for 18 seconds, and only people nearby hear it.
- **If nobody answers, the Night Manager comes to that phone.** So there is always an innocent reason to pick up.
- Whoever answers hears an offer in private and has 12 seconds to accept or refuse. Others can see them on the phone, but not what they say.
- Every call goes in the **call log**: the time, the room and whether someone answered. It never says who.

## Deals

A deal is one favor in exchange for a **reserved seat**, which no vote can take away.

| Deal | The favor |
|---|---|
| Lights out | Stand still in a named room for 6 seconds. Its lights fail. |
| Point them out | Stay close to a named person for 5 seconds. The Night Manager comes for them. |
| Miss the elevator | Do not be in the elevator at its next stop. |

- You can hold one deal at a time. Break it and you may be offered another.
- The Night Manager only sells as many seats as there were at the start of the night.
- Deals made from 4 AM add **safe passage**: once the favor is done, the Night Manager ignores you. Anyone watching may notice.
- **If you accept a deal and do not finish it by 6 AM, the Night Manager keeps you.**

## Elevator stops

The elevator waits 20 seconds at 2 AM and 4 AM. When the doors close, only the people inside can talk, read the call log and vote. Anyone can be voted for, including people who are not there.

The person with the most votes starts the 6 AM vote with one vote against them, and is handcuffed to someone until the next stop. A tie or a skip does nothing.

## 6 AM

1. The doors close. Anyone outside is left behind.
2. The Night Manager takes everyone aboard who still owes a favor.
3. If there are more people than seats, they vote. Those with the most votes stay behind until everyone fits. Ties are broken at random.
4. If a vote lands on someone with a reserved seat, the door stays open for them and the next person is left behind instead. That is how the others find out.

Afterwards the recap shows every deal, who made it and who refused.

## The Night Manager

It is the only thing that can kill. The host picks its level, and from 4 AM it is one level more aggressive, up to Relentless. It waits longer between catches in smaller groups: twice as long with 6 players as with 12.

## Not in this mode

Killer roles, special roles, takedowns, vents, sabotages, the emergency bell, body reports, ejection, evidence and secret goals.

## What to look for in a playtest

Play with at least 6 real people. Bots can fill seats, but they cannot tell you whether this works.

- Did anyone accept a deal? Did anyone refuse one and regret it?
- Did people argue about who answered a phone?
- Was the 6 AM vote tense, or already decided?
- Did anyone feel they had no chance after a stop?
- Did people understand the rules by the first elevator stop?

If people argue afterwards about who picked up, it works. The numbers above were tuned with bot matches only, and live in `shared/src/offer.ts`.
