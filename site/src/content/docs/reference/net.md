---
title: Net
description: One shared list of remotes, declared once and served on the server
---

```luau
local Net = require("@game/ReplicatedStorage/Twill/Net")
local buy = Net.Declare("BuyItem", { Net.Types.String(32) }, { Net.Types.Boolean })
Net.Handle(buy, function(player, itemId)
	return grant(player, itemId)
end, { Rate = 4, Reject = function() return false end })
```

Only declaration lives in `ReplicatedStorage`. Metering, screening, and every
player's allowance stay in the server half, which is never replicated. See
[Networking and wire format](/explanation/networking-and-wire-format/) for the
wire layout and screening rationale.

## Declaring

Declaring the same name twice hands back the same remote. Two scripts that both
need a remote each declare it without coordinating load order.

A clashing redeclaration is refused:

```text
'BuyItem' was already declared as (String) and cannot be redeclared as (NumberVarU)
```

Type comparison follows nesting and ignores struct key order. Types are passed
as arrays so one guard covers the arguments and the reply together.

## Readiness and queuing

The server assigns remote IDs, and clients receive them through transport
attributes. Declaring never waits. A reliable call made before its ID arrives
is queued (up to 64 calls per remote), after which the oldest call is dropped
with a warning naming the remote. Unreliable calls are not queued.

Both sides report ready once connected (`Net.IsReady()`), without waiting for
every remote ID. A remote declared only on a client logs a warning 30 seconds
after connecting, and its calls are held and never sent.

```luau
Net.OnReady(function()
	-- connected; calls on unnumbered remotes are still held until numbered
end)
```

## Screening order and wire safety

Every incoming client message passes through nine checks, cheapest first:

1. Weight: the whole message is weighed (instances included) against the player
   byte budget before any call opens.
2. Presence: calls from a player who has left are dropped.
3. Declared and served: unserved or undeclared remotes are skipped unread.
4. Channel: reliable vs unreliable mismatch is refused (`Channel`).
5. `MinimumRank`: refused before spending rate allowance (`Rank`).
6. `Rate`: always enforced per player per remote (`Rate`).
7. Decode: arguments decode under the wire safety checks below.
8. `Schema`: positional [`Schema`](/reference/schema/) rules run per argument.
9. `Validate`: caller-supplied predicate runs last.

Calls refused at steps 1 to 6 never decode, so `Reject` receives no arguments
and `Ask` returns nothing. Refusal logs are throttled to once every 5 seconds
per player and remote, reporting the suppressed count.

On the server, the decoder also enforces hostile-input guards:

- Lengths past the payload boundary, corrupt frames, and oversized payloads are
  dropped; other calls in the same message still arrive.
- Non-finite numbers (`NaN` or infinities) and invalid UTF-8 strings are
  refused unless declared with `Types.Unchecked` or sent as `Types.Buffer`.
- Undeclared `Static` or `Enum` indices and replies to unasked questions are
  refused.

## Measuring traffic

Studio reports no live network traffic, so bandwidth is measured on a live
server with `Net.GetStats` or `twill traffic` in the admin console.

```luau
Net.ResetStats()
task.wait(60)
local stats = Net.GetStats()
local kbps = stats.Received.Bytes * 8 / 1000 / stats.Seconds
```

Payload counts exclude Roblox's own engine framing. Replies to `Ask` are
counted under `(replies)`. Calls to undeclared remotes add to totals only.

| Reason | Meaning |
| :--- | :--- |
| `Budget` | The sender went over the byte budget. |
| `Malformed` | The message was not a payload, was in another format, or held too many calls. |
| `Unknown` | The call named a remote nobody declared. |
| `Unserved` | The remote has no handler. |
| `Rank` | The sender is below `MinimumRank`. |
| `Rate` | The sender went over the remote's rate. |
| `Schema` | An argument broke its `Schema` rule. |
| `Validate` | `Validate` refused the call or raised. |
| `Error` | The handler raised. |
| `Deadline` | The handler took longer than the reply deadline. |
| `Unreadable` | The call could not be decoded. |
| `Unwritable` | A value could not be encoded, so the call was never sent. |
| `Oversize` | A call exceeded one message limit: over 880 bytes unreliable, or over 16 KB from a client. |
| `Unsent` | The engine refused to send a message. |
| `Channel` | The call arrived on the wrong channel for its declaration. |
| `Busy` | The caller already had as many open questions as one player may. |

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| [`Net.Declare`](#netdeclare) | `[Server]` \| `[Client]` | `Remote` | Declares or returns a reliable remote. |
| [`Net.DeclareUnreliable`](#netdeclareunreliable) | `[Server]` \| `[Client]` | `Remote` | Declares an unreliable remote. |
| [`Net.Get`](#netget) | `[Server]` \| `[Client]` | `Remote` | Returns an already declared remote. |
| [`Net.List`](#netlist) | `[Server]` \| `[Client]` | `{ [string]: string }` | Lists declared remotes and signatures. |
| [`Net.IsReady`](#netisready) | `[Server]` \| `[Client]` | `boolean` | Reports whether this side can send. |
| [`Net.OnReady`](#netonready) | `[Server]` \| `[Client]` | `()` | Runs a callback once this side is ready. |
| [`Net.AwaitReady`](#netawaitready) | `[Server]` \| `[Client]` | `boolean` | Yields until ready or timeout expires. |
| [`Net.GetStats`](#netgetstats) | `[Server]` \| `[Client]` | `Stats` | Returns traffic and refusal counts. |
| [`Net.ResetStats`](#netresetstats) | `[Server]` \| `[Client]` | `()` | Resets all traffic counters. |
| [`Net.Handle`](#nethandle) | `[Server]` | `()` | Serves a remote with metering and guards. |
| [`Net.IsHandled`](#netishandled) | `[Server]` | `boolean` | Reports whether a remote has a handler. |
| [`Remote:Fire`](#remotefire) | `[Client]` | `boolean` | Sends a call to the server. |
| [`Remote:FireClient`](#remotefireclient) | `[Server]` | `boolean` / `()` | Sends a call to one or more clients. |
| [`Remote:Ask`](#remoteask) | `[Client]` | `...any` | Sends a request and yields for a reply. |
| [`Remote:TryAsk`](#remotetryask) | `[Client]` | `(Outcome, ...any)` | Yields for a reply with explicit outcome. |
| [`Remote:Connect`](#remoteconnect) | `[Client]` | `Connection` | Connects a listener (`Connect` / `Once`). |
| [`Remote:Wait`](#remotewait) | `[Client]` | `...any` | Yields for the next call on this remote. |

### `Net.Declare`

`[Server]` | `[Client]`

Declares a remote, or hands back the matching one already declared.

```luau
function Net.Declare(name: string, args: { any }?, response: { any }?): Remote
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `name` | `string` | The remote's name, shared by both sides. Must not be empty. |
| `args` | `{ any }?` | The argument types, in order. No arguments when left out. |
| `response` | `{ any }?` | The reply types. Passing this lets a client `Ask`, which then requires a `Reject` on the server. |

**Returns**

`Remote` - The handle to fire, or to hand to `Handle`.

Throws when the name was already declared with different types, when an argument
names a player, or when more than `65535` remotes are declared.

### `Net.DeclareUnreliable`

`[Server]` | `[Client]`

Declares a remote whose calls may be dropped rather than delayed.

```luau
function Net.DeclareUnreliable(name: string, args: { any }?): Remote
```

There is no `response` parameter, so a reply cannot be attached. Use it for
state a newer message supersedes: aim direction, cosmetic effects, or footsteps.
Calls larger than 880 bytes are dropped with a warning naming the remote.

### `Net.Get`

`[Server]` | `[Client]`

Returns a remote somebody already declared.

```luau
function Net.Get(name: string): Remote
```

Throws when nothing has declared that name. Use it rather than a second
`Declare` when a misspelled name should fail loudly.

### `Net.List`

`[Server]` | `[Client]`

Reports every remote declared so far, mapped to its number and type signature.

```luau
function Net.List(): { [string]: string }
```

This is the audit of what has been declared. Read it once everything has
finished declaring.

### `Net.IsReady`

`[Server]` | `[Client]`

Reports whether this side is connected, so calls send rather than queue.

```luau
function Net.IsReady(): boolean
```

A remote may still be waiting for its number from the server.

### `Net.OnReady`

`[Server]` | `[Client]`

Runs a callback once this side can send, at once when it already can.

```luau
function Net.OnReady(callback: () -> (), bag: Scope.Bag?)
```

Pass a [`Scope`](/reference/scope/) bag and the wait is cancelled with it.

### `Net.AwaitReady`

`[Server]` | `[Client]`

Waits until this side can send, giving up when the timeout runs out.

```luau
function Net.AwaitReady(timeout: number?): boolean
```

**Returns**

`boolean` - `true` when the network came up in time. Yields. Default timeout is
30 seconds.

### `Net.GetStats`

`[Server]` | `[Client]`

Returns what this side sent, received and refused since the count began.

```luau
function Net.GetStats(): Stats
```

**Returns**

`Stats` - A copy, safe to keep or change:

| Field | Type | Description |
| :--- | :--- | :--- |
| `Seconds` | `number` | How long the count has run. |
| `Sent` | `Traffic` | `Messages`, `Calls`, `Bytes` and `Instances` this side sent. |
| `Received` | `Traffic` | The same, for what arrived. |
| `Refused` | `{ [string]: number }` | Refusals by [reason](#measuring-traffic). |
| `Remotes` | `{ [string]: RemoteStats }` | Per remote name: `Sent` and `Received` (`Calls`, `Bytes`), and `Refused` by reason. |

### `Net.ResetStats`

`[Server]` | `[Client]`

Starts every count over from now.

```luau
function Net.ResetStats()
```

Reset before a window of play to measure that window alone.

### `Net.Handle`

`[Server]`

Serves a remote, metered and screened before the handler runs.

```luau
function Net.Handle(remote: Remote, handler: (player: Player, ...any) -> ...any, options: Options?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `remote` | `Remote` | The remote to serve. |
| `handler` | `(player: Player, ...any) -> ...any` | Receives the calling player first, then arguments. Replies are returned here. |
| `options` | `Options?` | See [Options](#options). |

Throws when the remote already has a handler, when a replying remote has no
`Reject`, when `Rate` is not above zero, or when an unreliable remote is given
a `Reject`.

A handler that raises is reported and treated as a refusal, returning `Reject`
for replying remotes. A handler that hangs past 10 seconds is answered with
`Reject` (`Deadline`).

Questions run on a reused thread per call so yielding does not block other
calls in the message. Each player may have 16 questions open at once; extra
calls reply with `Reject` (`Busy`).

### `Net.IsHandled`

`[Server]`

Reports whether a remote already has a handler.

```luau
function Net.IsHandled(remote: Remote): boolean
```

Lets a module inspect a remote rather than claiming it and raising.

### `Remote:Fire`

`[Client]`

Sends a call to the server.

```luau
function Remote:Fire(...: any): boolean
```

**Returns**

`boolean` - `false` when the call could not be written, and so will never
arrive.

### `Remote:FireClient`

`[Server]`

Sends a call to one player, several players, everyone, or everyone except one.

```luau
function Remote:FireClient(player: Player, ...: any): boolean
function Remote:FireClients(players: { Player }, ...: any)
function Remote:FireAllClients(...: any)
function Remote:FireAllExcept(except: Player, ...: any)
```

Calls in the same frame leave together as one message. `FireClient` returns
`false` when the call could not be written. Multi-target sends encode once and
copy per player unless the payload carries an `Instance`.

### `Remote:Ask`

`[Client]`

Asks the server and yields for the reply, `Reject` values, or nothing on
timeout.

```luau
function Remote:Ask(...: any): ...any
```

Yields. Throws when the remote has no reply type, or when 256 questions are
already waiting. If the remote is not yet numbered, `Ask` waits up to its
timeout for the number before giving up. `Ask` is client to server only.

### `Remote:TryAsk`

`[Client]`

Asks the server like `Ask`, returning the outcome before any reply values.

```luau
function Remote:TryAsk(...: any): (Outcome, ...any)
```

**Returns**

`Outcome` - one of the following. `...any` - what the server answered, or its
`Reject`.

| Outcome | Meaning |
| :--- | :--- |
| `Answered` | The handler answered. |
| `Refused` | A check or the handler refused, and the values are the `Reject`. Pre-decode refusals carry no values. |
| `TimedOut` | No answer came within the timeout. |
| `Unsent` | The question never left: the remote was never numbered, or the call could not be written. |

Use `TryAsk` instead of `Ask` when an answer of `nil`, a refusal, and a timeout
must be told apart. Yields and throws as `Ask` does.

### `Remote:Connect`

`[Client]`

Connects a listener to incoming server calls (`Connect` or `Once`).

```luau
function Remote:Connect(callback: (...any) -> (), bag: any?): Connection
function Remote:Once(callback: (...any) -> (), bag: any?): Connection
```

Throws on the server, where remotes are served with `Net.Handle`. The returned
connection carries `Disconnect` and `Destroy` so a bag holds it directly.

### `Remote:Wait`

`[Client]`

Waits for the next call on this remote.

```luau
function Remote:Wait(timeout: number?): ...any
```

**Returns**

`...any` - The call's arguments, or nothing when the wait ran out. Yields. The
default wait is 10 seconds.

Throws on the server, for the same reason as `Connect`.

### Types

Every argument is declared with a token from `Net.Types`. Both sides compile
from the declaration, so type tags never travel on the wire.

#### Numbers

| Token | Bytes | Range |
| --- | --- | --- |
| `NumberU8` `NumberU16` `NumberU32` | 1, 2, 4 | whole, not negative |
| `NumberI8` `NumberI16` `NumberI32` | 1, 2, 4 | whole, either sign |
| `NumberVarU` | 1-5 | whole, not negative, small ones cost less |
| `NumberVarI` | 1-5 | whole, either sign, small ones cost less |
| `NumberF16` `NumberF32` `NumberF64` | 2, 4, 8 | fractional |

`NumberVarU` reaches `34359738367`, and `NumberVarI` reaches from
`-17179869184` to `17179869183`. Above that range, carry a
[`BigNumber`](/reference/bignumber/) as text. Whole-number tokens refuse
fractions and out-of-range values at the sender. `NumberF16` preserves subnormal
numbers, infinities, and `NaN`.

#### Text and bytes

| Token | Notes |
| --- | --- |
| `String` | `Types.String(maximum)` sets the ceiling. 65536 bytes when unset. |
| `Buffer` | The same, for a `buffer`. |

Calls batch up to 60 KB from the server and 16 KB from a client. A single
server call larger than 60 KB sends as its own message; a single client call
over 16 KB is refused locally as `Oversize`. The server refuses non-UTF-8
strings from a client unless declared with `Types.Unchecked` or `Types.Buffer`.

#### Positions and rotations

| Token | Bytes | Keeps |
| --- | --- | --- |
| `Vector2F16` `Vector2F32` | 4, 8 | |
| `Vector3F16` `Vector3F32` | 6, 12 | |
| `Vector3Fixed(scale)` | 6 | whole steps of the declared scale |
| `CFrame` | 48 | everything, including skew and reflection |
| `CFrameRot` | 16 | rigid transforms only |
| `CFrameRotF16` | 10 | rigid, at lower positional precision |

`CFrameRot` and `CFrameRotF16` refuse transforms that scale, skew, or mirror.

#### Everything else

`Boolean`, `Nil`, `Color3` (three bytes), `Color3F32`, `BrickColor`, `UDim`,
`UDim2`, `Rect`, `Region3`, `NumberRange`, `TweenInfo`, `DateTime`,
`NumberSequence`, `ColorSequence`.

#### Compound

| Constructor | Meaning |
| --- | --- |
| `Types.Array(element, maximum?)` | A run of one repeated element (default ceiling 8192) |
| `Types.Struct({ Field = token })` | Fixed named fields, whose names never reach the wire |
| `Types.Map(key, value, maximum?)` | Keys and values whose count is known when sent (default ceiling 4096) |
| `Types.Optional(token)` | A value that may be absent, one byte to say which |
| `Types.Union(a, b, ...)` | One of a closed set of shapes |
| `Types.Enum(Enum.KeyCode)` | One item of one enum, sent as its place in it |
| `Types.Static({ "alpha", "beta" })` | One of a closed set of constants |
| `Types.Any` | A value of a shape nobody declared |
| `Types.Unchecked(token)` | Skips server finite-number and UTF-8 checks on client input |

Arrays of booleans, fixed-width numbers, or strings use a packed fast path (a
thousand booleans is 125 bytes). `Union` members must be distinguishable from
the runtime value alone or include the widest shared member (such as
`Union(NumberU8, NumberF64)`).

#### `Types.Any`

`Types.Any` encodes tagged values within direction-based bounds:

| Ceiling | Client to server | Server to client |
| :--- | ---: | ---: |
| Depth | 16 | 64 |
| Parts in one call | 4096 | 1048576 |
| Entries in one table | 4096 | 65535 |
| Bytes in one string or buffer | 65536 | 1048576 |

Cyclic tables and unsupported values are refused with the path to them. Pass
`Types.Any({ OnUnencodable = "skip" })` to omit unsupported fields instead.

#### Instances and players

`Types.Instance` sends a reference beside the payload; `Types.Instance("Model")`
checks the class on arrival. Unreplicated or streamed-out instances decode as
`nil`. Validate ownership and reach in [`Validate`](#validate).

`Types.Player` is forbidden in argument lists because the server handler already
receives the verified sender first. For a server-to-client message naming
another player, use `Types.Instance("Player")`.

### Options

```luau
export type Options = {
	Rate: number?,
	MinimumRank: number?,
	Schema: { Rewrite }?,
	Validate: ((player: Player, ...any) -> boolean)?,
	Reject: ((player: Player, ...any) -> ...any)?,
}
```

#### Rate

Calls per second, per player, per remote (defaults to 20). Below 1 acts as a
cooldown with a burst of 1. Values of zero or less throw at `Handle`. A
separate per-player byte budget (8000 bytes/s, 24000 burst, plus 40 bytes per
message and 16 bytes per instance) runs before decoding.

#### MinimumRank

Refuses callers whose [`Authorization`](/reference/authorization/) rank is below
this threshold, checked before spending rate allowance.

#### Schema

Positional [`Schema`](/reference/schema/) rules checked after wire decoding.
Leave an entry `nil` to skip that argument.

#### Validate

```luau
Validate = function(player, itemId)
	return owns(player, itemId)
end
```

Runs after `Schema` for ownership or game-state checks. Return `true` to admit;
anything else (or raising) refuses the call.

#### Reject

```luau
Reject = function(player, itemId)
	return false, "not allowed"
end
```

Required on every replying remote. Returns the reply values when a decoded call
is refused, errors, or hits the reply deadline.

## Limits

| Limit | Value |
| :--- | ---: |
| Remotes per game | 65535 |
| Calls per message | 200 |
| Reliable message size, from the server | 60 KB |
| Reliable message size, from a client | 16 KB |
| Unreliable message size | 880 bytes |
| String and buffer ceiling, unset | 65536 bytes |
| Array ceiling, unset | 8192 entries |
| Map ceiling, unset | 4096 entries |
| Default rate, per player per remote | 20 per second |
| Byte budget, per player | 8000 per second, 24000 burst |
| Charged per message, on top of its bytes | 40 bytes |
| Charged per instance reference | 16 bytes |
| Questions waiting at once | 256 |
| Questions open at once on the server, per player | 16 |
| Calls held before the network is up | 64 per remote |
| `Ask` and `Wait` default timeout | 10 seconds |
| Reply deadline on the server | 10 seconds |
| `AwaitReady` default timeout | 30 seconds |
| Client send interval | 1/60 second |
| Refusal reports | 1 per 5 seconds, per player and remote |
| Reports of a call that could not be written | 1 per 5 seconds, per remote |
| `Types.Any` bounds | See [`Types.Any`](#typesany) |
