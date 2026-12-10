---
title: Gate actions by rank
description: Name your own permission levels, decide them on the server, and read them safely on both sides
---

Feature gates fail when the same script that hides a button also decides
whether the action is allowed. Twill splits those two checks through
[`Authorization`](/reference/authorization/).

The server decides a player's rank once on join and publishes it as a read-only
attribute. A client reads that attribute to show or hide UI, and the server
checks the rank again before running any action.

Prerequisites: [`Lifecycle`](/reference/lifecycle/) for server boot and
[`Net`](/reference/net/) if gating remote handlers.

## Name the levels

Twill ships no rank names, because permission tiers belong to your game. Put
yours in a shared module.

```luau title="ReplicatedStorage/Shared/Ranks"
return table.freeze({
	Guest = 0,
	Player = 10,
	Tester = 50,
	Moderator = 70,
	Admin = 90,
	Owner = 100,
})
```

Higher numbers grant higher access. Numbering by tens lets you insert a level
later without renumbering existing ranks or changing what stored ranks mean.

## Decide them

Call `Authorization.Configure` once, on the server, during `Init`. Calling it a
second time throws an error.

```luau title="ServerScriptService/Services/PermissionService"
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ServerScriptService/Twill")
local Ranks = require(ReplicatedStorage.Shared.Ranks)

Twill.Authorization.Configure({
	-- Default rank before any lookup finishes.
	Default = Ranks.Player,

	-- Applied immediately with no web call.
	Users = {
		[123456] = Ranks.Owner,
		[789012] = Ranks.Admin,
	},
})
```

## Decide them from a group

`Resolve` covers group checks and saved ranks. It runs once per player and may
yield, so the player holds their `Users` entry or `Default` until it returns.

:::caution[Distinguish "not a member" from "could not ask"]
`InGroup` returns `false` both when a player is outside the group and when
Roblox could not be reached. `GetGroupStanding` returns `nil` on a failed
lookup and does not cache the failure. If a group outage should not demote
moderators, call `GetGroupStanding` and check for `nil` explicitly.
:::

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Authorization.Configure({
	Default = Ranks.Player,
	Users = { [123456] = Ranks.Owner },

	Resolve = function(player)
		if Twill.Authorization.InGroup(player, 1234567, 200) then
			return Ranks.Moderator
		end

		if Twill.Authorization.InGroup(player, 1234567) then
			return Ranks.Tester
		end

		-- Returning nil keeps Users and Default intact. Returning Ranks.Player
		-- here would overwrite the Users table and demote named owners.
		return nil
	end,
})
```

## Enforce on the server

Server checks are the only enforcement boundary. For remotes, set `MinimumRank`
in `Net.Handle`:

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Net.Handle(Remotes.StartRound, onStartRound, {
	-- Checked before rate allowances, so unauthorised callers burn no budget.
	MinimumRank = Ranks.Moderator,

	Reject = function()
		return false, "not allowed"
	end,
})
```

For server-side actions outside a remote handler, check `AtLeast` directly:

```luau
local Twill = require("@game/ServerScriptService/Twill")

if not Twill.Authorization.AtLeast(player, Ranks.Moderator) then
	return
end
```

`GetRank` reads an attribute, so call it at the moment you decide. Storing a
rank in a local variable before a yield risks acting on a stale rank.

## Read on the client

The rank travels as a player attribute, so a controller reads it without a
remote or a yield.

```luau title="ReplicatedStorage/Client/Controllers/AdminController"
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ReplicatedStorage/Twill")
local Ranks = require(ReplicatedStorage.Shared.Ranks)

local AdminController = {}

function AdminController.Start()
	local player = Players.LocalPlayer

	local function refresh()
		button.Visible = Twill.Authorization.AtLeast(player, Ranks.Moderator)
	end

	-- Apply the current rank first; OnChanged will not fire for an earlier set.
	refresh()

	-- Follow future updates from Resolve or SetRank.
	Twill.Scope.Framework():Connect(Twill.Authorization.OnChanged(player), refresh)
end

return AdminController
```

Clients can read the attribute but cannot replicate changes to it. Hiding a
button on the client is safe; trusting a client claim about its rank is not.

## Promote at runtime

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Authorization.SetRank(player, Ranks.Tester)
```

The attribute updates and `OnChanged` fires on both sides. `SetRank` lasts for
the current session only. To persist promotions, save them in
[`Data`](/reference/data/)
and read them back inside `Resolve`.

## Web quota

Group lookups spend the server's HTTP budget. `GetGroupStanding` remembers its
result for the player's session and cleans up via
[`Scope.Player`](/reference/scope/), so calling it more than once in `Resolve`
costs one lookup.

Resolve group standing on join inside `Resolve` rather than polling all players
on a timer.

## Verify it works

1. Start Play Solo in Studio with your user id in `Users` set to `Ranks.Owner`.
2. Inspect `Players.<YourName>` in Explorer and confirm the `TwillRank`
   attribute matches `Ranks.Owner`.
3. Lower your rank to `Ranks.Guest` from the server command bar via `SetRank`,
   confirm your client UI hides, and verify a remote guarded by `MinimumRank`
   returns `"not allowed"`.
