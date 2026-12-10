---
title: Authorization
description: Who is allowed to do what
---

```luau
local Authorization = require("@game/ReplicatedStorage/Twill").Authorization

if Authorization.AtLeast(player, Ranks.Moderator) then
	openThePanel(player)
end
```

A rank is a number. You name the numbers yourself, in a table both sides can
read, and higher means more.

```luau
-- ReplicatedStorage/Shared/Ranks
return table.freeze({
	Guest = 0,
	Player = 10,
	Tester = 50,
	Moderator = 70,
	Owner = 100,
})
```

Twill ships no rank names of its own. A game with two levels and a game with
twelve both use a plain table of numbers.

For patterns, see [Gate actions by rank](/guides/ranks-and-permissions/).

## Deciding a rank

The server decides ranks once, during `Init`.

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Authorization.Configure({
	Default = Ranks.Player,
	Users = { [123456] = Ranks.Owner },

	Resolve = function(player)
		return if inGroup(player) then Ranks.Moderator else nil
	end,
})
```

`Users` and `Default` answer at once, so a player holds a rank while `Resolve`
runs. `Resolve` may yield; if it returns anything other than a number, or if
`SetRank` already ran for that player, the existing rank stays.

## Reading a rank

The rank travels as a player attribute named `TwillRank`, so reading works the
same on both sides without a remote.

```luau
if Twill.Authorization.GetRank(player) >= Ranks.Moderator then
	-- ...
end
```

A client can read that attribute but cannot write it. Hiding a button by rank is
safe; trusting a client's claim about its own rank is not.

Server actions must check rank on the server, such as through
[`MinimumRank`](/reference/net/#minimumrank) on `Net.Handle`. On a client,
`Configure`, `SetRank`, `GetUserRank`, `GetGroupStanding`, and `InGroup` throw
as server only, and the `Users` table never reaches clients.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Authorization.GetRank` | `[Server]` \| `[Client]` | `number` | Read a player's rank |
| `Authorization.AtLeast` | `[Server]` \| `[Client]` | `boolean` | Check whether rank meets a minimum |
| `Authorization.OnChanged` | `[Server]` \| `[Client]` | `RBXScriptSignal` | Watch rank attribute changes |
| `Authorization.Attribute` | `[Server]` \| `[Client]` | `string` | Attribute name (`"TwillRank"`) |
| `Authorization.Configure` | `[Server]` | `()` | Configure default, named users, and resolver |
| `Authorization.SetRank` | `[Server]` | `()` | Override rank for the session |
| `Authorization.GetUserRank` | `[Server]` | `number?` | Look up rank from `Users` by user id |
| `Authorization.GetGroupStanding` | `[Server]` | `GroupStanding?` | Read cached group roles for a player |
| `Authorization.InGroup` | `[Server]` | `boolean` | Check group membership and minimum role rank |

### `Authorization.GetRank`

`[Server]` | `[Client]`

Returns a player's rank.

```luau
function Authorization.GetRank(player: Player): number
```

**Returns**

`number` - Their rank, or zero when none has been decided.

A player whose rank has not been decided yet reads as zero, so an early check
refuses rather than admits.

### `Authorization.AtLeast`

`[Server]` | `[Client]`

Reports whether a player's rank reaches at least the one given.

```luau
function Authorization.AtLeast(player: Player, rank: number): boolean
```

**Returns**

`boolean` - `true` when they reach it.

Reading this on a client controls UI visibility only, never authority.

### `Authorization.OnChanged`

`[Server]` | `[Client]`

Returns a signal that fires when a player's rank is decided or changed.

```luau
function Authorization.OnChanged(player: Player): RBXScriptSignal
```

**Returns**

`RBXScriptSignal` - Fires on every change, carrying nothing.

This is the attribute's own changed signal. Read the current rank first, then
connect, because a rank decided earlier never fires this signal.

### `Authorization.Attribute`

`[Server]` | `[Client]`

The attribute name a rank is published under.

```luau
Authorization.Attribute   --> "TwillRank"
```

Useful when binding UI directly to the attribute without calling `GetRank`.

### `Authorization.Configure`

`[Server]`

Sets who holds which rank.

```luau
function Authorization.Configure(config: Config)

export type Config = {
	Default: number?,
	Users: { [number]: number }?,
	Resolve: ((player: Player) -> number?)?,
}
```

**Config**

| Field | Type | Description |
| :--- | :--- | :--- |
| `Default` | `number?` | The rank everybody starts at. Zero when left out. |
| `Users` | `{ [number]: number }?` | Ranks by user id, answered without waiting. |
| `Resolve` | `((player: Player) -> number?)?` | Decides what a table cannot. May yield. |

Call once during `Init` before anything checks ranks. Throws on a second call.

Players already on the server when `Configure` runs are resolved too. A
`Resolve` that throws logs at `Error` and leaves the player's current rank; one
that returns after the player leaves does nothing.

### `Authorization.SetRank`

`[Server]`

Overrides a player's rank for the rest of their session.

```luau
function Authorization.SetRank(player: Player, rank: number)
```

Throws when the rank is not a number.

The override is not saved: the player rejoins at whatever `Configure` resolves.
To persist promotions, write to [`Data`](/reference/data/) and read it back in
`Resolve`.

The [`rank` command](/reference/admin/#rank) calls this with rank-hierarchy
guards that `SetRank` itself does not enforce. Never route untrusted player
requests directly into `SetRank`.

### `Authorization.GetUserRank`

`[Server]`

Returns the rank the `Users` table names for a user, whether or not they are on
this server.

```luau
function Authorization.GetUserRank(userId: number): number?
```

**Returns**

`number?` - The named rank, or `nil` when `Users` does not name that user.

Throws when `userId` is not a number. A rank decided only by `Resolve` is
unknown while the user is away.

### `Authorization.GetGroupStanding`

`[Server]`

Returns a player's standing in a group.

```luau
function Authorization.GetGroupStanding(player: Player, groupId: number): GroupStanding?

export type GroupStanding = {
	IsMember: boolean,
	Ranks: { number },
	Roles: { string },
}
```

**Returns**

`GroupStanding?` - Their membership, or `nil` when the lookup failed. Yields on
the first call per player and group.

Throws when `groupId` is not a number.

Results are cached for the session and released through
[`Scope.Player`](/reference/scope/). A failed lookup is not cached and logs at
`Warn`.

`nil` means unknown, not that the player is outside the group. Role changes
while in-game apply on rejoin. Check for `nil` explicitly if a group outage
should not demote staff.

### `Authorization.InGroup`

`[Server]`

Reports whether a player belongs to a group, optionally at a rank or above.

```luau
function Authorization.InGroup(player: Player, groupId: number, minimumRank: number?): boolean
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | The player to check. |
| `groupId` | `number` | The group to check them against. |
| `minimumRank` | `number?` | Lowest group rank that counts. Any member when left out. |

**Returns**

`boolean` - `true` when they belong, at that rank or above. Yields.

A failed lookup returns `false`, so an outage never grants access.
