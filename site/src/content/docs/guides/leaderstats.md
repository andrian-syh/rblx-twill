---
title: Show stats in the player list
description: Bind the Roblox player list to replicated state, and understand what it can and cannot sort
---

Use [`Leaderstats`](/reference/leaderstats/) to mirror replicated keys into each
player's `leaderstats` folder automatically. Because Roblox replicates
`leaderstats` to every player in the server, binding stats to existing
[`Replication`](/reference/replication/)
keys avoids maintaining separate update loops.

Prerequisites: [`Replication`](/reference/replication/) and [`Data`](/reference/data/)
if binding saved player stats.

## Bind

Call `Leaderstats.Bind` on the server during `Start`. Binding multiple stats to
the same `Key` attaches one listener, and subsequent `Bind` calls add more
entries without clearing earlier ones. Duplicate stat names throw an error.

```luau title="ServerScriptService/Services/StatsService"
local Twill = require("@game/ServerScriptService/Twill")

local StatsService = {}

function StatsService.Start()
	Twill.Leaderstats.Bind({
		-- Key is the published Replication key; Path is the field inside it.
		{ Name = "Coins", Key = "Data", Path = "Stats.Coins" },
		{ Name = "Wins",  Key = "Data", Path = "Stats.Wins" },

		-- Omit Path to bind a whole shared key for every player.
		{ Name = "Wave",  Key = "Wave" },
	})
end

return StatsService
```

## Make the values exist

An entry watching `"Data"` requires `Data.Configure` to replicate those fields:

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Data.Configure({
	Store = "PlayerData",
	Template = { Stats = { Coins = 0, Wins = 0 } },

	-- Replicates Stats so Leaderstats can mirror Stats.Coins and Stats.Wins.
	Replicate = { "Stats" },
})
```

A shared key is published directly through `Replication.Set`:

```luau
Twill.Replication.Set("Wave", 1)
```

## What it can sort

`Leaderstats` picks the Roblox value object from each stat's runtime type and
replaces the object automatically if the type changes.

:::caution[`IntValue` and `NumberValue` only]
Roblox's player list sorts `IntValue` and `NumberValue` columns only. Text
columns display their formatted string but never sort.
:::

| Value | Object | Sorts |
| --- | --- | --- |
| Whole number | `IntValue` | Yes |
| Fractional number | `NumberValue` | Yes |
| String | `StringValue` | No |
| Boolean | `BoolValue` | No |
| [`BigNumber`](/reference/bignumber/) | `StringValue`, formatted | No |

Because a `BigNumber` formats into a `StringValue`, it renders with suffixes
but cannot sort. Where player list ranking matters, maintain a clamped plain
number alongside the exact `BigNumber` and bind that field instead:

```luau
-- Keep exact currency in data.Coins; bind Stats.CoinsRank for sorting.
data.Stats.CoinsRank = math.min(Twill.BigNumber.ToNumber(data.Coins), 2^53 - 1)
```

## Decimals

```luau
{ Name = "Rating", Key = "Data", Path = "Stats.Rating", Places = 2 }
```

`Places` controls decimal places when formatting a `BigNumber` into text.
Plain numbers are written into `IntValue` or `NumberValue` unmodified.

## Bind keys that change at human pace

Every update to a bound key replicates `leaderstats` changes to every player on
the server. Avoid binding keys that change every frame.

For values that update continuously, throttle replication so the player list
updates at most once per interval:

```luau
Twill.Replication.SetThrottle("Position", 1)
```

Or publish a separate summary key for `leaderstats` while keeping fast updates
on a non-leaderstats key.

## Force a refresh

```luau
Twill.Leaderstats.Refresh(player)
```

Bound stats update automatically when their keys change. Call `Refresh` only if
underlying state changed without firing `Replication.OnChanged`.

## Verify it works

1. Start Play Solo and inspect `Players.<YourName>.leaderstats` in Explorer.
2. Confirm `Coins`, `Wins`, and `Wave` appear with the expected value object
   classes (`IntValue` or `NumberValue`).
3. Change `data.Stats.Coins` or call `Twill.Replication.Set("Wave", 2)` on the
   server and confirm both the `leaderstats` value and the top-right player
   list update immediately.
