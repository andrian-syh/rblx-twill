---
title: Leaderstats
description: The Roblox player list, filled from replicated state
---

```luau
local Leaderstats = require("@game/ServerScriptService/Twill/Leaderstats")
Leaderstats.Bind({
	{ Name = "Coins", Key = "Data", Path = "Stats.Coins" },
	{ Name = "Wave", Key = "Wave" },
})
```

**Server only.** Requiring this from a client fails at the require.

Each entry watches one replicated key and writes what it finds into a value
object in a `leaderstats` folder under the player. The same write that reaches
clients updates the player list, and a shared key updates it for everyone at
once. The folder lives on the player, so it leaves when they do.

For trade-offs, see [Show stats in the player list](/guides/leaderstats/).

## Value objects

The value object is chosen from the value itself and replaced if the value
later needs a different type, so a stat that outgrows its holder keeps showing.

| Value | Object |
| :--- | :--- |
| Whole number | `IntValue` |
| Fractional number | `NumberValue` |
| String | `StringValue` |
| Boolean | `BoolValue` |
| [`BigNumber`](/reference/bignumber/) | `StringValue`, formatted |

A value that cannot be mapped to one of these leaves the stat unchanged rather
than clearing it.

The Roblox player list sorts `IntValue` and `NumberValue` only. Strings never
sort, so a formatted big number displays without ranking. When ranking matters,
store a clamped plain number alongside the big number and bind that.

## Update frequency

A key written every frame updates the player list every frame, and the player
list replicates to every client.

For values that change continuously, throttle the key with
[`SetThrottle`](/reference/replication/#replicationsetthrottle) or bind a
separate, coarser key.

## API

### `Leaderstats.Bind`

`[Server]`

Binds stats to published keys and fills the list for players already present.

```luau
function Leaderstats.Bind(newEntries: { Entry })

export type Entry = {
	Name: string,
	Key: string,
	Path: string?,
	Places: number?,
}
```

**Entry**

| Field | Type | Description |
| :--- | :--- | :--- |
| `Name` | `string` | Column heading and value object name. Non-empty. |
| `Key` | `string` | The [`Replication`](/reference/replication/) key to watch. Non-empty. |
| `Path` | `string?` | Dotted path inside that key. Omit to watch the whole key. |
| `Places` | `number?` | Decimal places for a formatted [`BigNumber`](/reference/bignumber/). |

Throws on a malformed entry list, naming the field that failed, or on a stat
name that is already bound.

Binding appends to earlier bindings so each system can register its own stats
independently. Binding multiple stats to one key creates one listener on that
key.

### `Leaderstats.Refresh`

`[Server]`

Writes every bound stat onto a player.

```luau
function Leaderstats.Refresh(player: Player)
```

Throws when given anything other than a `Player`.
