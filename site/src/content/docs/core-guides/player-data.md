---
title: Store and save player data
description: Set up a profile, add fields safely over time, and read data for players who are not here
---

Use this guide to configure player data storage, read and mutate live profiles,
evolve schemas across releases, validate saves, and inspect or edit offline
users.

Prerequisites: complete
[Installing Twill](/getting-started/installation/)
and
[Write a service](/core-guides/services/).
For session locking, envelope layout, and shutdown flushing, see
[Data and session lifecycle](/explanation/data-and-sessions/).

## Set up the store

Call `Data.Configure` and `Lifecycle.SetPlayerGate(Twill.Data.Gate)` before
`Lifecycle.Start` so no service receives a player before their profile loads.

```luau title="ServerScriptService/Main"
local Twill = require("@game/ServerScriptService/Twill")

Twill.Data.Configure({
	Store = "PlayerData",
	Version = 1,
	Template = {
		Coins = 0,
		Inventory = {},
		Stats = { Wins = 0, Losses = 0 },
	},
})

Twill.Lifecycle.SetPlayerGate(Twill.Data.Gate)
Twill.Lifecycle.Start(script.Parent.Services)
```

## Read and write

`Data.Get` returns the live profile table. Mutate it directly and `Store` saves
changes on its autosave interval and at shutdown.

```luau
function ShopService.OnPlayerReady(player, data)
	data.Coins += 100
end
```

```luau
local data = Twill.Data.Get(player)
if not data then
	return
end

data.Stats.Wins += 1
```

There is no manual commit step, and no save call belongs in `BindToClose`. Twill
flushes all active sessions during shutdown for up to 25 seconds.

:::caution[Re-check after every yield]
A player can leave or lose their session lock while your code yields. Always
verify `Data.IsReady(player)` after any yield before reading or writing `data`.
:::

```luau
local ok = someYieldingCall()

if not ok or not Twill.Data.IsReady(player) then
	return
end

Twill.Data.Get(player).Coins += 10
```

## Add a field later

Add new fields to `Template`. Existing profiles fill missing keys recursively on
load without needing a migration step.

```luau
Template = {
	Coins = 0,
	Inventory = {},
	Stats = { Wins = 0, Losses = 0 },
	Pets = {}, -- new; existing profiles get {} on next load
}
```

## Change a field later

Renaming, reshaping, or recomputing an existing field requires a migration.
Increment `Version` and add a step keyed by the version it produces:

```luau
Twill.Data.Configure({
	Store = "PlayerData",
	Version = 3,
	Template = { Coins = 0, Stats = { Wins = 0 } },
	Migrations = {
		[2] = function(data)
			data.Coins = data.Money or 0
			data.Money = nil
		end,
		[3] = function(data)
			data.Stats = { Wins = tonumber(data.Wins) or 0 }
		end,
	},
})
```

Steps run in ascending order on a copy of stored data, and only on existing
profiles. Fresh profiles start from `Template` stamped at the current `Version`.

If a migration step throws an error, `Data` discards the copy, leaves stored
data untouched, and kicks the player rather than serving a half-migrated save.

:::danger[Never renumber a shipped migration]
Each stored profile records its `__twillVersion` number. Renumbering a step
after release causes live profiles to skip a step or run one twice. Append a new
version number instead.
:::

## Refuse data that should never be saved

A bug that writes negative currency or removes a required field gets saved like
any other edit unless guarded. Supply `Validate` to reject invalid states before
they reach storage:

```luau
Twill.Data.Configure({
	-- ...
	Validate = function(data)
		return data.Coins >= 0, "coins cannot go below zero"
	end,
})
```

`Validate` must return `true` to permit a save; throwing an error counts as a
refusal. When a save is refused, the last valid save remains in storage and
Twill logs the reason. Each branch accepts its own `Validate` function.

`Data.Edit` and `Data.Reset` also test changes against `Validate` on a copy
first and return `"refused"` if the check fails.

## Store a Roblox value

A DataStore stores JSON. Writing a `Vector3` directly into `data` succeeds at
assignment, then blocks the save later when `Store` validates what can be
stored. Encode Roblox types with `Serialize.Encode` first:

```luau
data.Home = Twill.Serialize.Encode(spawnPoint.Position)
-- ...
local home = Twill.Serialize.Decode(data.Home)
```

See
[Store Roblox values safely](/guides/storing-roblox-values/)
and
[`Serialize`](/reference/serialize/)
for supported types and table key rules.

## Show data on the client

List fields in `Replicate` and Twill pushes updates to the owning client
automatically when those fields change:

```luau
Twill.Data.Configure({
	-- ...
	Replicate = { "Coins", "Stats" },
})
```

```luau title="client"
Twill.Replication.Subscribe("Data.Coins", function(coins)
	label.Text = Twill.Format.Comma(coins or 0)
end)
```

Only the listed fields travel, and only to their owning player.

## Data for a player who is not here

`Data.GetOffline` reads a user's stored profile without taking session ownership
from any active server:

```luau
local data = Twill.Data.GetOffline(userId)
```

The returned table is read-only.

## Write to a player who is not here

`Data.Edit` updates a field by user ID across servers:

```luau
local outcome = Twill.Data.Edit(userId, "main", "Coins", 500)
```

Pass `"main"` for the main profile or a branch name. `Data` applies the edit
locally if this server owns the session, delivers it via cross-server mail if
another server owns it, or queues it in storage until the user next loads. It
never overwrites an active session owned by another server.

Check the returned
[outcome](/reference/data/#outcome-type):
`"unsupported"` means the value needs
[`Serialize.Encode`](/reference/serialize/)
first, and `"refused"` means `Validate` rejected the new state.

## Move a large collection off the main profile

Keep the main profile small so joins stay fast. Move heavy or rarely read tables
into named branches:

```luau
Twill.Data.Configure({
	-- ...
	Branches = {
		Pets = {
			Template = { Owned = {} },
			Version = 1,
		},
	},
})
```

```luau
local pets = Twill.Data.GetBranch(player, "Pets")
	or Twill.Data.LoadBranch(player, "Pets")
```

`GetBranch` returns immediately without yielding; `LoadBranch` yields to open
the branch session if it is not loaded yet.

## Verify a write landed

Use `Data.SaveNow` when another system must wait until a write reaches storage:

```luau
local landed = Twill.Data.SaveNow(player, function(saved)
	return saved.Coins >= expected
end, 10)
```

Only a save that read `data` after `SaveNow` started counts toward the check, so
an earlier in-flight autosave cannot confirm a newer change.
[`Monetization`](/reference/monetization/)
already handles this for developer product receipts.

## Verify saves in Studio

Enable **Studio Access to API Services** under **Game Settings → Security**.
Without API access, Twill logs a warning and falls back to an in-memory mock
store that discards data when the session stops.

1. Press **Play** and mutate a field on join (such as `data.Visits += 1`).
2. Stop the session, then press **Play** again.
3. Confirm in Studio Output that `Visits` incremented to `2` and no
   `[Twill.Data]` or `[Twill.Store]` errors appeared.
4. Inspect live metadata from the server Command Bar with
   `print(Twill.Data.Inspect(player.UserId, "main"))`.
