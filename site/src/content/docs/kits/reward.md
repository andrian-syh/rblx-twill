---
title: Reward
description: Daily claims, streaks and time away, each kept in the same write as its reward
---

```luau
local Reward = require("@game/ServerScriptService/Twill").Kits.Reward

Reward.Configure({ Tracks = { Daily = { Rewards = { 100, 200, 400 } } }, Grant = grant })
local claimed, reason, claim = Reward.Claim(player, "Daily")
```

Reward ships inside Twill and loads only when required. It requires
[`Data`](/reference/data/) configured, decides when a player may be rewarded,
and delegates granting to your `Grant` callback.

## Days and claims

| Half | Holds |
| :--- | :--- |
| `ReplicatedStorage.Twill.Kits.Reward` | Client reads of tracks, with `Calendar` inside it. |
| `ServerScriptService.Twill.Kits.Reward` | Every claim, mend, and offline collection. |

`Calendar` holds the day rules both halves share so the client displays the same
status the server computes. The kit declares no remotes; clients ask through a
remote of your own.

Every day has a number counted from `ResetHour` in UTC:

```luau
local today = math.floor((os.time() - ResetHour * 3600) / 86400)
```

The server's clock decides, and UTC has no daylight saving time, so the reset
never drifts. A track saves the last claimed day number, and claims open only
on a later day.

`Claim` runs `Grant` and records the claim inside one
[`Data.Transact`](/reference/data/#datatransact):

| `Grant` | Result |
| :--- | :--- |
| Returns `true` | The reward stays and the day is claimed. |
| Returns `false` and a reason | Everything is undone, and `Claim` returns that reason. The day stays open. |
| Raises or yields | Everything is undone. The day stays open. |
| Leaves data the store's `Validate` refuses | Everything is undone. The day stays open. |

```luau
Grant = function(player, claim)
	local reward = claim.Reward
	assert(Wallet.Add(player, "Coins", reward.Coins, "TimedReward"))
	return Inventory.Add(player, reward.Item)
end,
```

Asking again on a claimed day returns `false` and changes nothing. Session
locking keeps a player's data on one server at a time. Inside a `Data.Transact`
of your own, raise on a `false` return from `Claim` to undo the outer
transaction.

## Streaks and mending

A track's `Rewards` list is one cycle. After the last reward, the cycle wraps
back to index 1 while `Streak` and `Total` keep growing.

| `Miss` | A missed day |
| :--- | :--- |
| `"Keep"` | Costs nothing. The cycle advances by total claims, and the streak restarts at 1. |
| `"Reset"` | Breaks the streak. The cycle follows the streak, restarting at reward 1. |

`Grace` sets how many days a player may miss without breaking the streak. With
`Grace = 1`, claiming Monday and Wednesday keeps the streak. Streaks break only
when the next claim runs (`claim.Broke == true`). Use `claim.Streak` and
`claim.Total` in `Grant` for milestone bonuses.

`Mend` repairs a broken streak before the next claim by filling missed days so
the next claim keeps the streak. Your `Mend` callback sets the price and refuses
by returning `false` and a reason:

```luau
Mend = function(player, mend)
	if mend.Missed > 3 then
		return false, "too late to mend"
	end
	return Wallet.Spend(player, "Gems", 50 * mend.Missed)
end,
```

The mend and its price run in one transaction. Once a player claims after a
break, the old streak is gone and nothing remains to mend.

## Time away

`Reward.Offline` passes your `Offline.Grant` callback the seconds a player was
away, once per session:

```luau
Offline = {
	Cap = 8 * 3600,
	Grant = function(player, away)
		return Wallet.Add(player, "Coins", away.Seconds * 2, "TimedReward")
	end,
},
```

| Case | Seconds |
| :--- | :--- |
| A player never seen before | `0`, and `Offline.Grant` is not called. |
| Away longer than `Cap` | `Cap`. `away.Raw` holds the uncapped duration. |
| A last sighting later than the server's clock | `0`. The sighting is not moved back. |

Call `Reward.Offline` as soon as the player's data is ready. On the first call
in a session, whether collected or refused, the kit starts stamping `Seen`
every 60 seconds and on leave so play time after a refused grant does not count
as time away on the next join.

If `Offline.Grant` refuses, a retry in that same session still counts from the
sighting recorded before the session began.

Call `Reward.Offline` in every place a player can join. A place that never calls
it does not stamp `Seen`, so play there counts as time away on the next
collection. Return `true` for absences too short to earn anything, since
`Wallet.Add` refuses `0`.

## Saved data and the client

```luau
data.Reward = {
	Seen = 1792886400,
	Tracks = { Daily = { Last = 20751, Streak = 4, Total = 37 } },
}
```

The kit creates `Reward` on first use, so leave it out of `Template`. List
`Reward` under `Replicate` for client reads, and call `Reward.Check` inside
`Validate`:

```luau
Data.Configure({
	Store = "PlayerData",
	Template = { Wallet = { Coins = 0 } },
	Replicate = { "Wallet", "Reward" },
	Validate = function(data)
		local valid, problem = Wallet.Check(data)
		if not valid then
			return false, problem
		end
		return Reward.Check(data)
	end,
})
```

Unconfigured tracks stay in saved data untouched. In a live game, moving
`ResetHour` earlier opens one extra claim, and changing `Rewards` length shifts
every player's cycle position.

Claim remotes need no arguments because the server knows both player and day:

```luau
local claimDaily = Net.Declare("ClaimDaily", {}, { Types.Boolean })

Net.Handle(claimDaily, function(player)
	return (Reward.Claim(player, "Daily"))
end, { Rate = 2, Reject = function() return false end })
```

On the client, `Reward.Observe` derives status from the replicated `TwillReward`
rules and the player's replicated data by the server clock:

```luau
local Reward = require("@game/ReplicatedStorage/Twill").Kits.Reward

Reward.Observe("Daily", function(status)
	button.Visible = status ~= nil and status.Claimable
end, bag)
```

A new day changes no saved data, so `Observe` does not fire at midnight. Count
down to `status.NextAt` to update the UI when the day turns over.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Reward.Configure` | `[Server]` | nothing | Sets up tracks, reset hour, and offline rules. |
| `Reward.Claim` | `[Server]` | `(boolean, string?, Claim?)` | Claims today's reward on a track. |
| `Reward.Mend` | `[Server]` | `(boolean, string?, Mend?)` | Repairs a broken streak before next claim. |
| `Reward.Offline` | `[Server]` | `(boolean, string?, number?)` | Collects time away once per session. |
| `Reward.Status` | `[Server]` | `Status?` | Describes a player's track without mutating. |
| `Reward.Today` | `[Server]` | `number` | Returns today's UTC day number. |
| `Reward.NextReset` | `[Server]` | `number` | Returns Unix timestamp of next reset. |
| `Reward.Check` | `[Server]` | `(boolean, string?)` | Validates saved reward state structure. |
| `Reward.OnChanged` | `[Server]` | `Signal` | Fires on committed claims, mends, and collections. |
| `Reward.Status` | `[Client]` | `Status?` | Reads this player's track status. |
| `Reward.Observe` | `[Client]` | `any` | Subscribes to track status changes. |
| `Reward.NextReset` | `[Client]` | `number?` | Returns Unix timestamp of next reset. |

### `Reward.Configure`

`[Server]`

Sets up the tracks and time away once after `Data.Configure`.

```luau
function Reward.Configure(config: Config)
```

**Parameters**

| Name | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `ResetHour` | `number?` | `0` | UTC hour (0 to 23) when the day turns over. |
| `Tracks` | `{ [string]: Track }?` | none | Track definitions keyed by name. |
| `Grant` | `(player, claim) -> (boolean, string?)` | none | Grants a claim reward. Required with `Tracks`. |
| `Mend` | `((player, mend) -> (boolean, string?))?` | none | Takes the mend price. Required for `Mend`. |
| `Offline` | `{ Cap: number, Grant: (player, away) -> (boolean, string?) }?` | none | Time away cap in whole seconds and grant handler. |
| `Clock` | `(() -> number)?` | `os.time` | Server clock in Unix seconds, for tests. |

Each track takes:

| Field | Type | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `Rewards` | `{ any }` | none | Non-empty reward cycle passed to `Grant`. |
| `Miss` | `"Keep" \| "Reset"` | `"Keep"` | What a missed day costs. |
| `Grace` | `number?` | `0` | Days a player may miss without breaking the streak. |

Requires `Tracks`, `Offline`, or both. Throws on a second call, before `Data`
is configured, or on an invalid config; a failing call changes nothing.
`Grant`, `Mend`, and `Offline.Grant` run inside transactions and must not yield.

### `Reward.Claim`

`[Server]`

Claims today's reward on a track.

```luau
function Reward.Claim(player: Player, track: string): (boolean, string?, Claim?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who claims. |
| `track` | `string` | The track, as configured. |

**Returns**

`boolean` - `true` when granted. `string?` - why it was not. `Claim?` - the
claim table when granted.

| Field | Meaning |
| :--- | :--- |
| `Track` | The track claimed. |
| `Reward` | The reward from `Rewards`. |
| `Day` | Place in the cycle, from 1. |
| `Streak` | Resulting streak after this claim. |
| `Total` | Total claims made on the track. |
| `Today` | Number of the day claimed. |
| `Broke` | `true` when this claim broke a prior streak. |

`Grant` receives the same `Claim` table. Throws before `Configure`.

### `Reward.Mend`

`[Server]`

Mends a broken streak before the next claim.

```luau
function Reward.Mend(player: Player, track: string): (boolean, string?, Mend?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose streak to mend. |
| `track` | `string` | The track, as configured. |

**Returns**

`boolean` - `true` when mended. `string?` - why it was not. `Mend?` - `Track`,
`Missed` days, and the preserved `Streak`.

The `Mend` callback receives the same `Mend` table. Throws before `Configure`.

### `Reward.Offline`

`[Server]`

Hands the game a player's time away, once per session.

```luau
function Reward.Offline(player: Player): (boolean, string?, number?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who returned. |

**Returns**

`boolean` - `true` when collected, including 0 seconds. `string?` - why it was
not. `number?` - seconds counted.

`Offline.Grant` receives `Seconds`, `Raw` (uncapped seconds), `From` (last
sighting), and `To` (now). The first call in a session starts stamping `Seen`
every 60 seconds and on leave even if `Offline.Grant` refuses, while a retry in
the same session still counts from the pre-session sighting. Throws before
`Configure`.

### `Reward.Status`

`[Server]`

Describes one of a player's tracks without changing state.

```luau
function Reward.Status(player: Player, track: string): Status?
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose track to read. |
| `track` | `string` | The track, as configured. |

**Returns**

`Status?` - `nil` while data is not loaded or for an unknown track.

| Field | Meaning |
| :--- | :--- |
| `Claimable` | `true` when a claim is open today. |
| `Day` | Cycle index the next claim brings. |
| `Streak` | Current streak, or `0` once broken. |
| `Total` | Total claims made on the track. |
| `NextAt` | Unix timestamp when the next claim opens. |
| `BreaksAt` | Unix timestamp when the streak breaks without a claim, or `nil`. |

Throws before `Configure`.

### `Reward.Today`

`[Server]`

Returns today's UTC day number.

```luau
function Reward.Today(): number
```

**Returns**

`number` - Today's day number, shared across all servers.

Throws before `Configure`.

### `Reward.NextReset`

`[Server]`

Returns when the next day starts, in seconds since the Unix epoch.

```luau
function Reward.NextReset(): number
```

**Returns**

`number` - Unix timestamp of the next reset.

Throws before `Configure`.

### `Reward.Check`

`[Server]`

Reports whether saved reward state is well formed.

```luau
function Reward.Check(data: { [string]: any }): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `data` | `{ [string]: any }` | The player data table to validate. |

**Returns**

`boolean` - `true` when every track holds whole numbers with `Streak >= 1` and
`Total >= Streak`. `string?` - the first fault.

### `Reward.OnChanged`

`[Server]`

Fires for each claim, mend, and collection that stays.

```luau
Reward.OnChanged: Signal<(player: Player, change: Change) -> ()>
```

| `Action` | Other fields |
| :--- | :--- |
| `claimed` | `Track`, `Day`, `Streak`, `Total`, `Broke` |
| `mended` | `Track`, `Missed`, `Streak` |
| `collected` | `Seconds` |

Changes inside `Data.Transact` fire once the transaction commits, never when
undone.

### Client calls

`[Client]`

| Call | Returns |
| :--- | :--- |
| `Reward.Status(track)` | The track's `Status`. `nil` before rules and data arrive. |
| `Reward.Observe(track, callback, owner?)` | A subscription. Runs with status when saved state changes. |
| `Reward.NextReset()` | Next reset timestamp. `nil` before rules arrive. |

Each is refused on the server, where `Twill.Kits.Reward` is the server half.

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| `ResetHour` | 0 to 23 | Fixed |
| Track name | 64 characters, no dot | Fixed |
| Last sighting stamped | Every 60 seconds | Fixed |
| Time away collected | Once per session | Fixed |
