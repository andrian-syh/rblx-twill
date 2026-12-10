---
title: Write a service
description: The shape of a service, what belongs in each boot phase, and how a player reaches it
---

Use this guide to write a server-side service, control its boot order, wire it
to player join and leave events, and verify that it boots in Studio.

Prerequisites: complete
[Installing Twill](/getting-started/installation/)
and the
[Quick start](/getting-started/quick-start/)
so `ServerScriptService/Twill` and `ServerScriptService/Services` exist.

A **service** is a server-side `ModuleScript` that returns a table.
[`Lifecycle`](/reference/lifecycle/)
discovers it, boots it in an order you control, and passes each player to it
once their data is loaded.

Its client-side counterpart is a
[controller](/core-guides/controllers/).
Both share the same module shape and boot calls; the two names keep server and
client modules distinct.

Every hook and field is optional, so this is a complete service:

```luau title="ServerScriptService/Services/WelcomeService"
local WelcomeService = {}

function WelcomeService.OnPlayerReady(player, data)
	print(`{player.Name} arrived`)
end

return WelcomeService
```

## Where services live

`Lifecycle.Start` scans the folder or list of folders you pass it. Only direct
`ModuleScript` children that return a table are booted.

```text
ServerScriptService
├── Twill
├── Services
│   ├── ShopService
│   └── CombatService
└── Main
```

Any direct `ModuleScript` returning a table is treated as a service, including a
plain data table such as an item catalogue. Keep plain data modules outside the
folders you pass to `Start`.

Nesting a folder inside `Services` does not extend the search. Twill logs a
warning rather than booting nested folders, so pass inner folders to `Start`
explicitly:

```luau
Twill.Lifecycle.Start({
	ServerScriptService.Services,
	ServerScriptService.Systems,
})
```

## The full shape

```luau
local ShopService = {}

ShopService.Priority = 10   -- lower boots first; ties break by name
ShopService.Critical = true -- a failed Init or Start locks the server

function ShopService.Init() end
function ShopService.Start() end
function ShopService.OnPlayerReady(player, data, bag) end
function ShopService.OnPlayerRemoving(player) end

return ShopService
```

`Lifecycle` calls every hook dot-style, so hooks never receive `self`. Write
`function ShopService.Start()`, not `function ShopService:Start()`.

## Init or Start

Put a service's own state setup in `Init` and any cross-service calls or loops
in `Start`. Mixing them creates bugs that surface only when boot order changes.

| Phase | `Init` | `Start` |
| :--- | :--- | :--- |
| Runs | Sequentially, for every service | On its own thread, after all `Init` finish |
| Put here | Own tables and configuration | Connections, loops, calls to other services |
| Reaching another service | Unsafe; it may not be initialised yet | Safe |

Each `Start` runs on its own thread, so a service that yields in `Start` does
not hold up the rest. Boot order sets when each `Start` begins, not when it
finishes. If a service needs something another `Start` builds, ask for it when
needed rather than assuming that `Start` has already returned.

```luau
function ShopService.Init()
	-- Only this service's own state.
	ShopService.stock = {}
end

function ShopService.Start()
	-- Everything that reaches outward waits until here.
	Twill.Net.Handle(Remotes.BuyItem, onBuy, { Rate = 2, Reject = refuse })

	local combat = Twill.Lifecycle.Get("CombatService")
	combat.RegisterShop(ShopService)
end
```

## Two services that need each other

Services never `require` each other. `Lifecycle.Get` reads a registry filled
when the folders were collected, before any `Init` ran, so no `require` cycle
can form:

```luau
function InventoryService.Start()
	Twill.Lifecycle.Get("EconomyService").RegisterSink(InventoryService)
end

function EconomyService.Start()
	Twill.Lifecycle.Get("InventoryService").RegisterSource(EconomyService)
end
```

Every `Init` finishes before any `Start` begins, and each `Start` runs on its
own thread without waiting on another. Boot cannot deadlock unless a module
creates one of two mistakes:

- Requiring a sibling service directly with `require`, which forms a Luau
  require cycle and fails at load time.
- Blocking inside `Start` for state set by another service's `Start` while that
  service blocks on the first.

When two services should not reference each other by name,
[`Replication.OnChanged`](/reference/replication/)
lets one react to another's published state.

## Configuration comes before Start

`Start` begins admitting players, so framework configuration belongs before it.

```luau title="ServerScriptService/Main"
local Twill = require("@game/ServerScriptService/Twill")

Twill.Data.Configure({ Store = "PlayerData", Template = { Coins = 100 } })
Twill.Authorization.Configure({ Default = 10, Users = { [1] = 100 } })
Twill.Lifecycle.SetPlayerGate(Twill.Data.Gate)

Twill.Lifecycle.Start(script.Parent.Services)
```

See
[Framework architecture](/explanation/architecture/)
for the full boot sequence and how the gate fits into it.

## Receiving a player

`OnPlayerReady` runs once per player after the gate releases them. It receives
the player, the value released by the gate, and a player-scoped bag:

```luau
function ShopService.OnPlayerReady(player, data, bag)
	-- With Data.Gate, `data` is the player's live profile table.
	data.Visits += 1

	-- `bag` closes when the player leaves, disconnecting this listener.
	bag:Connect(player.Chatted, onChatted)
end
```

That third argument is why most services never call [`Scope`](/reference/scope/)
directly. Everything placed in `bag` cleans up when the player leaves or when
the server shuts down.

`OnPlayerRemoving` runs in reverse boot order so a service still sees lower
priority dependencies while unwinding. `bag` closes only after every
`OnPlayerRemoving` hook finishes.

`OnPlayerRemoving` runs only for players who reached `OnPlayerReady`. A player
who left while still held by the gate never triggered `OnPlayerReady`, though
`Scope` still closes their bag.

## A service that guards a remote

Putting the hooks together, a service declares its handler locally and registers
it during `Start`:

```luau title="ServerScriptService/Services/ShopService"
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ServerScriptService/Twill")
local Remotes = require(ReplicatedStorage.Shared.Remotes.Shop)

local ShopService = {}

local CATALOG = {
	sword = 50,
	shield = 75,
	potion = 10,
}

-- Receives the firing player first after clearing rate and schema checks.
local function onBuy(player: Player, itemId: string): (boolean, string)
	local price = CATALOG[itemId]
	if not price then
		return false, "no such item"
	end

	-- Nil means their session is not open (before gate release or after leave).
	local data = Twill.Data.Get(player)
	if not data then
		return false, "not ready"
	end

	if data.Coins < price then
		return false, "not enough coins"
	end

	-- Mutating the live profile schedules saving; there is no commit step.
	data.Coins -= price
	table.insert(data.Inventory, itemId)

	return true, `bought {itemId}`
end

function ShopService.Start()
	Twill.Net.Handle(Remotes.BuyItem, onBuy, {
		Rate = 2,
		Schema = { { "string", 1, 20 } },
		Reject = function()
			return false, "slow down"
		end,
	})
end

return ShopService
```

## Failing loudly

Mark a service `Critical` when leaving it unbooted risks data loss or broken
gameplay.

:::caution[Mark data and security services as Critical]
A non-critical service that errors in `Init` or `Start` logs the failure and
lets the server keep admitting players. If a service that configures storage or
ranks fails silently, players can join without data or security checks.
:::

```luau
ShopService.Critical = true
```

When a critical service errors in `Init` or `Start`, `Lifecycle` kicks all
current and joining players and records the reason in
`Lifecycle.GetFailure()`.

## Verify boot order and output

Press **Play** in Roblox Studio. Expected Studio Output:

```text
[Twill.Lifecycle] booted 1 module
Player1 arrived
```

To confirm boot order or check for a failed boot from a server script or the
Studio Command Bar:

```luau
local Twill = require("@game/ServerScriptService/Twill")
print(Twill.Lifecycle.GetBootOrder())
print(Twill.Lifecycle.GetFailure())
```

`GetBootOrder()` prints an array of service names sorted by `Priority` then
name, and `GetFailure()` prints `nil` when all critical services booted.

## Next

- [Write a controller](/core-guides/controllers/)
  uses the same module shape on the client.
- [Define and serve remotes](/core-guides/networking/)
  covers validation, rank gating, and auditing client traffic.
- [Store and save player data](/core-guides/player-data/)
  covers migrations, branches, and editing offline players.
