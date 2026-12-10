---
title: Write a controller
description: The client-side unit, what it may assume, and how it receives state without asking for it
---

Use this guide to boot client-side controllers with `Lifecycle`, subscribe to
replicated state, clean up character work, and send requests to the server.

Prerequisites: complete
[Installing Twill](/getting-started/installation/)
and
[Write a service](/core-guides/services/).

A **controller** is a client-side `ModuleScript` that returns a table. It uses
the same module shape and
[`Lifecycle`](/reference/lifecycle/)
boot phases as a service; the two names keep client and server modules distinct.

```luau title="ReplicatedStorage/Client/Controllers/HudController"
local HudController = {}

function HudController.Start()
	print("client booted")
end

return HudController
```

## Booting the client

Start client controllers from one `LocalScript` in `StarterPlayerScripts`:

```luau title="StarterPlayerScripts/Client"
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ReplicatedStorage/Twill")

local controllers = ReplicatedStorage:WaitForChild("Client"):WaitForChild("Controllers")
Twill.Lifecycle.Start(controllers)
```

Controllers live where the client can read them, such as `ReplicatedStorage` or
`StarterPlayerScripts`. Never store secrets or server-only rules inside client
modules.

## What the client gets, and what it does not

`Lifecycle` runs the same discovery and boot phases on both sides with one
difference:

| Capability | Service (server) | Controller (client) |
| :--- | :--- | :--- |
| Discovery, `Priority`, `Critical` | Yes | Yes |
| `Init` then `Start` | Yes | Yes |
| `OnPlayerReady` / `OnPlayerRemoving` | Yes | No |

Each side keeps its own boot registry, so folders passed to `Start` on the
server are invisible on the client. On the client, `Players.PlayerAdded` fires
for other players joining the server, so per-player lifecycle hooks do not run
there.

Read `Players.LocalPlayer` inside `Start`, and react to replicated state rather
than join events.

## Receiving state

Controllers never pull state from the server. Instead, the server pushes state
through
[`Replication`](/reference/replication/),
and controllers subscribe to keys or dot-separated paths:

```luau title="ReplicatedStorage/Client/Controllers/HudController"
local Twill = require("@game/ReplicatedStorage/Twill")

local HudController = {}

function HudController.Start()
	local coinLabel = getCoinLabel()

	-- Fires immediately if already received, then on every subsequent change.
	Twill.Replication.Subscribe("Data.Coins", function(coins)
		coinLabel.Text = Twill.Format.Comma(coins or 0)
	end)
end

return HudController
```

Naming `"Coins"` in `Data.Configure({ Replicate = { "Coins" } })` causes the
server to publish updates to `Data.Coins` automatically whenever `data.Coins`
changes.

A client announces readiness to receive state the first time `Replication` is
required on that client. If no client script ever requires `Replication` (or
`Twill.Replication`), the server sends no replicated keys to that player.

### Waiting instead of subscribing

When a controller cannot render until a key arrives, call `WaitFor` inside
`Start` rather than at module top level:

```luau
local Twill = require("@game/ReplicatedStorage/Twill")
local logger = Twill.Log.new("Hud")

local HudController = {}

function HudController.Start()
	local loadout, arrived = Twill.Replication.WaitFor("Data.Loadout", 15)

	if not arrived then
		logger:Warn("loadout never arrived; drawing empty state")
		return
	end

	draw(loadout)
end

return HudController
```

## Cleaning up

A controller receives no player bag because one client session belongs to one
local player. Use
[`Scope`](/reference/scope/)
directly to bind work to the character, alive state, or full client session:

```luau
local RunService = game:GetService("RunService")

local Twill = require("@game/ReplicatedStorage/Twill")

local function onCharacterAdded(character: Model)
	-- Closes as soon as the humanoid dies or the character is removed.
	Twill.Scope.Alive(character):Connect(RunService.RenderStepped, updateCrosshair)

	-- Closes when the character is removed at respawn, after death effects.
	Twill.Scope.Character(character):Add(spawnDeathEffect)
end
```

Long-lived client connections belong in `Scope.Framework()`.

## Calling the server

Declare shared remotes in a module both sides require, then call them from a
controller:

```luau title="ReplicatedStorage/Shared/Remotes/Shop"
local Net = require("@game/ReplicatedStorage/Twill/Net")
local Types = Net.Types

return {
	BuyItem = Net.Declare("BuyItem", { Types.String(32) }, { Types.Boolean, Types.String(64) }),
}
```

```luau title="ReplicatedStorage/Client/Controllers/ShopController"
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage.Shared.Remotes.Shop)

local ShopController = {}

function ShopController.Start()
	buyButton.Activated:Connect(function()
		-- Replies from the server, so Ask yields until answered or rejected.
		local bought, message = Remotes.BuyItem:Ask("sword")

		if not bought then
			showToast(message)
		end
	end)
end

return ShopController
```

Reliable calls made before the server sends its remote ID table are queued up
to 64 calls per remote and flushed once connected. Call `Net.OnReady` only when
you need to run code after transport connection. See
[Networking and wire format](/explanation/networking-and-wire-format/)
for how readiness and batching work.

## What a controller must never decide

The client renders UI and sends requests; the server owns every game rule and
permission check.

:::caution[Enforce permissions on the server too]
Reading a player's rank on the client hides restricted buttons, not restricted
remotes. Any player can fire a remote directly, so always enforce `MinimumRank`
and state checks in your server handler.
:::

```luau
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ReplicatedStorage/Twill")
local Ranks = require(ReplicatedStorage.Shared.Ranks)

if Twill.Authorization.AtLeast(Players.LocalPlayer, Ranks.Moderator) then
	moderatorPanel.Visible = true
end
```

## Verify client boot

Press **Play** in Roblox Studio. Expected Studio Output from
`StarterPlayerScripts`:

```text
[Twill.Lifecycle] booted 1 module
client booted
```

To verify transport readiness and cached state from the client side of the
Studio Command Bar:

```luau
local Twill = require("@game/ReplicatedStorage/Twill")
print("Net ready:", Twill.Net.IsReady())
print("Cached coins:", Twill.Replication.Get("Data.Coins"))
```

## Next

- [Replicate state to clients](/core-guides/replicating-state/)
  covers the server publisher side.
- [Define and serve remotes](/core-guides/networking/)
  covers server validation, rate limits, and replies.
- [Clean up connections and instances](/core-guides/cleanup-and-lifetimes/)
  covers all `Scope` lifetimes in detail.
