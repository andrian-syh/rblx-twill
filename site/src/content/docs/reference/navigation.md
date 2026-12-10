---
title: Navigation
description: Agents that walk somewhere, and one loop driving all of them
---

```luau
local Navigation = require("@game/ReplicatedStorage/Twill").Navigation
local agent = Navigation.new(npc, nil, bag)

agent.Arrived:Connect(onArrived)
agent:GoTo(workspace.Target)
```

`PathfindingService` supplies the route. This module runs one loop that ticks
ten times a second, caps concurrent route requests under one budget, and
requests new routes only when goals change or paths block. The loop stops once
no agent is moving and nothing is waiting for a route.

It does not share one route across multiple agents, turn agents off by distance
from players, pool models, or replicate NPC state. Use `Agent:Stop` for
distance culling and [`Replication`](/reference/replication/) for sending route
progress to clients.

## Queue and route budget

`GoTo` does not yield. It records the goal, takes its turn in the queue, and
answers through a signal.

```luau
agent:GoTo(target)
agent.Arrived:Connect(onThere)
agent.Failed:Connect(onGaveUp)
```

Asking again replaces whatever was asked before, however far along it was. The
abandoned request is dropped when it comes back rather than racing the new
one, so only the current request reports.

Requests wait in a queue, and at most four are worked out at once unless you
raise or lower the limit with `Navigation.SetBudget(8)`. Nothing is dropped by
the queue. An agent waiting for a new route after a blockage keeps walking its
current route, an agent given a new goal halts until the new route arrives, and
`Stop` removes an agent from the queue.

When something blocks the route ahead, the module requests a fresh route. A
blockage behind the agent is ignored, and repeated blockages wait at least
`Repath` seconds before asking again. No signal fires when a repath succeeds; a
repath that fails fires `Failed`.

## Ground targets and movement

`PathfindingService` routes to the nearest place an agent can stand, not the
exact point named. A goal in the air or below the floor resolves to the ground
beneath it. `unreachable` means no route exists near the goal, not that the
named point itself is unstandable.

Distance to a waypoint is measured across the ground on the X and Z axes only,
so a waypoint directly above or below an agent counts as reached.

A model with a `Humanoid` needs no movement callbacks. Anything else supplies
its own `Move`, and optionally `Jump` for jump waypoints:

```luau
local drone = Navigation.new(model, {
	Move = function(position)
		alignPosition.Position = position
	end,
})
```

`Move` is called repeatedly while approaching a waypoint, so it sets a
destination rather than starting a journey. Arrival is decided by distance to
the waypoint; `Humanoid` jumps are skipped while the humanoid is in the air.

## Failures and progress

| Reason | What happened |
| :--- | :--- |
| `unreachable` | No route near the goal, or the engine refused the request. |
| `too far` | The goal is more than 3000 studs away, so no route was attempted. |
| `stuck` | The agent stopped getting nearer to its current waypoint. |
| `gone` | The model left the world mid-journey. |
| `faulted` | `Move` or `Jump` raised. The error is logged, and other agents keep moving. |

Stuck detection measures progress rather than speed. An agent that has not
closed the distance by half a stud for its whole `Patience` counts as stuck,
whether it uses a humanoid, a custom mover, or physics.

## Route markers

```luau
Navigation.new(npc, { Visualize = true })
```

Neon balls appear under a `TwillNavigation` folder in `workspace`: green for an
ordinary step, yellow for a jump, and red for the goal. Markers are removed
when the route ends, and the folder is created only on the first request.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Navigation.new` | `[Server]` \| `[Client]` | `Agent` | Create an agent for a model |
| `Options` | `[Server]` \| `[Client]` | Type | Pathfinding, movement, and patience settings |
| `Agent:GoTo` | `[Server]` \| `[Client]` | `()` | Queue a route to a target |
| `Agent:Stop` | `[Server]` \| `[Client]` | `()` | Halt movement and clear the route |
| `Agent:Destroy` | `[Server]` \| `[Client]` | `()` | Disconnect signals and release resources |
| `Navigation.SetBudget` | `[Server]` \| `[Client]` | `()` | Cap concurrent route computations |
| `Navigation.GetStats` | `[Server]` \| `[Client]` | `Stats` | Read route and queue counters |

### `Navigation.new`

`[Server]` | `[Client]`

Creates an agent that walks a model somewhere.

```luau
function Navigation.new(model: Model, options: Options?, owner: Scope.Bag?): Agent
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `model` | `Model` | What is being walked. No `PrimaryPart` is required. |
| `options` | `Options?` | Pathfinding parameters, custom movement, and patience. |
| `owner` | `Scope.Bag?` | The bag the agent belongs to. Unowned when left out. |

**Returns**

`Agent` - An agent standing still, waiting for a goal.

Throws when given something other than a `Model`, when the model has no
`Humanoid` and no `Move` is given, or when `Arrival`, `Repath`, or `Patience`
is out of range.

On a server, the model's parts are assigned server network ownership on creation
and when new parts are added. A player's own character is left alone. The agent
is destroyed when its model is destroyed, whether or not it has an owner.

### `Options`

```luau
export type Options = {
	Agent: { [string]: any }?,
	Move: ((position: Vector3) -> ())?,
	Jump: (() -> ())?,
	Arrival: number?,
	Repath: number?,
	Patience: number?,
	Visualize: boolean?,
}
```

| Field | Default | Meaning |
| :--- | :--- | :--- |
| `Agent` | none | Passed to `CreatePath` unchanged (`AgentRadius`, `AgentHeight`, `AgentCanJump`, `AgentCanClimb`, `WaypointSpacing`, `Costs`, `PathSettings`). |
| `Move` | the humanoid's | Called repeatedly with the current waypoint position. |
| `Jump` | the humanoid's | Called once for a waypoint that asks for a jump. |
| `Arrival` | 3 | Distance in studs that counts as reaching a waypoint. Above zero. |
| `Repath` | 0.5 | Minimum seconds between answering blockages. Zero or more. |
| `Patience` | 3 | Seconds without getting nearer before giving up. Above zero. |
| `Visualize` | `false` | Whether to draw route markers. |

`PathfindingModifier` and `PathfindingLink` work through `Agent.Costs`.

### `Agent:GoTo`

`[Server]` | `[Client]`

Sends the agent to a place.

```luau
function Agent:GoTo(target: Target)

export type Target = Vector3 | BasePart | Model
```

Does not yield. The outcome arrives through `Arrived` or `Failed`.

Throws on a destroyed agent or an unsupported target type. A part or model is
read at its pivot once when the route is computed; ask again to follow a moving
target.

### `Agent:Stop`

`[Server]` | `[Client]`

Stops the agent where it stands and drops the route it was following.

```luau
function Agent:Stop()
```

Fires `Cancelled` without firing `Arrived` or `Failed`, and calls `Move` once
with the agent's current position to halt a humanoid.

### `Agent:Destroy`

`[Server]` | `[Client]`

Releases everything the agent holds.

```luau
function Agent:Destroy()
```

Safe to call more than once, and safe to leave to a
[`Scope`](/reference/scope/) bag.

### Agent readings

| Field | Type | Meaning |
| :--- | :--- | :--- |
| `Model` | `Model` | What is being walked. |
| `Goal` | `Target?` | What was last asked for. |
| `Route` | `{ PathWaypoint }` | The waypoints being followed. |
| `Index` | `number` | Which waypoint it is heading for. Zero while still. |
| `Moving` | `boolean` | Whether it is travelling. |
| `Partial` | `boolean` | Whether the route stops short of the goal. |

These fields are read-only state; `Route` is the held list, not a copy. Steer
with `GoTo` and `Stop`.

Waypoints closer than two studs to the next are thinned out before walking,
unless the waypoint asks for a jump. `Partial` follows the engine's status when
`Agent.PathSettings` requests partial paths, and is `false` otherwise. Unknown
non-error `PathStatus` values with non-empty waypoints are still walked.

### Agent signals

```luau
Arrived: Signal<(partial: boolean) -> ()>
Failed: Signal<(reason: Reason) -> ()>
Cancelled: Signal<() -> ()>
```

| Signal | Fires when |
| :--- | :--- |
| `Arrived` | The last waypoint was reached. `partial` is true when short of the goal. |
| `Failed` | The journey ended without arriving. See [Failures and progress](#failures-and-progress). |
| `Cancelled` | A goal was asked for, the agent was stopped, or it was destroyed. |

`Cancelled` fires on every `GoTo`, including the first, so listeners handle one
lifecycle pattern.

### `Navigation.SetBudget`

`[Server]` | `[Client]`

Sets how many routes may be worked out at once across every agent.

```luau
function Navigation.SetBudget(limit: number)
```

Throws when the limit is not a whole number of one or more. Defaults to four.

### `Navigation.GetStats`

`[Server]` | `[Client]`

Returns what has been worked out and what is still waiting.

```luau
function Navigation.GetStats(): Stats

export type Stats = {
	Computed: number,
	Refused: number,
	Waiting: number,
	Working: number,
	Listed: number,
}
```

**Returns**

`Stats` - A snapshot table of route and agent counts.

`Computed` and `Refused` are running totals for the session. `Waiting`,
`Working`, and `Listed` are the queued requests, active computations, and
moving agents right now.

## Limits

| Limit | Value |
| :--- | ---: |
| Loop tick | 10 times a second |
| Routes worked out at once | 4, until `SetBudget` |
| Furthest goal | 3000 studs |
| Waypoints closer than this are dropped | 2 studs |
| Progress that counts as getting nearer | 0.5 studs |
