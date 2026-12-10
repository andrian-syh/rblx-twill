---
title: Add a feature
description: Build one feature in a Weave project, from the state it owns to a two-client playtest
---

Follow these eight steps to build a Shop feature where a player triggers a
proximity prompt to buy an item with coins. The project needs the
[folder map](/architecture/folder-map/)
and Twill installed first.

| Step | Action | File or location |
| :--- | :--- | :--- |
| 1 | Assign state owners | Design decision (no file) |
| 2 | Declare client requests | `ReplicatedStorage/Shared/Remotes/Shop` |
| 3 | Define public catalogue items | `ReplicatedStorage/Shared/ShopCatalog` |
| 4 | Add saved fields and wire `Main` | `Modules/PlayerData`, `ServerScriptService/Main` |
| 5 | Write the coin owner service | `ServerScriptService/Services/CoinService` |
| 6 | Write pricing and shop service | `Modules/Shop/Pricing`, `Services/ShopService` |
| 7 | Write shop view and controller | `Client/Modules/Shop/ShopView`, `Controllers/ShopController` |
| 8 | Tag world prompt, check, playtest | `Workspace`, `README`, local two-player server |

## 1. Name the state and its owner

Assign every saved field to one writer entry before writing code. Any other
feature calls that owner instead of mutating data directly, keeping
[R6](/architecture/rules/#r6-one-owner-writes-each-piece-of-saved-state).

| Field | Owner | Why |
| :--- | :--- | :--- |
| `Coins` | `CoinService` | Other features spend coins too, so coins need one owner. |
| `Items` | `ShopService` | Only the shop grants items. |

## 2. Declare what a client may ask

Create one remote module per feature under `Shared/Remotes` using the narrowest
types that fit. The client sends an item id and receives a status boolean plus a
message, never supplying a price.

```luau title="ReplicatedStorage/Shared/Remotes/Shop"
--[[
	Everything a client may ask of the shop. Both sides require this module.
]]
local Net = require("@game/ReplicatedStorage/Twill/Net")
local Types = Net.Types

return {
	BuyItem = Net.Declare("BuyItem", { Types.String(32) }, { Types.Boolean, Types.String(64) }),
}
```

## 3. Add the public definitions

Store non-secret item data in `Shared/ShopCatalog` so both server and client
can read item ids and base prices. Adding an item later edits only this table.

```luau title="ReplicatedStorage/Shared/ShopCatalog"
--[[
	The items the shop sells, by id. Clients read this, so nothing here is secret.
]]
return {
	Potion = { Price = 10 },
	Shield = { Price = 40 },
	Sword = { Price = 50 },
}
```

## 4. Add the saved fields

Declare the saved player template and replicated fields in
`ServerScriptService/Modules/PlayerData`. `Replicate` lists the fields sent to
the owning player's client.

```luau title="ServerScriptService/Modules/PlayerData"
--[[
	The saved shape of a player and the fields their own client may see.
	Each field has one owner, and only the owner writes it.

	Coins is owned by CoinService. Items is owned by ShopService.
]]
return {
	Store = "PlayerData",
	Version = 1,
	Template = {
		Coins = 100,
		Items = {},
	},
	Replicate = { "Coins", "Items" },
}
```

Pass `PlayerData` into `Twill.Data.Configure` inside `Main`. Once wired, `Main`
needs no edits for later features.

```luau title="ServerScriptService/Main"
-- // VARIABLES // --

-- [ Services ] --
local ServerScriptService = game:GetService("ServerScriptService")

-- [ Modules ] --
local Twill = require("@game/ServerScriptService/Twill")
local PlayerData = require(ServerScriptService.Modules.PlayerData)

-- // INITIALIZATION // --

Twill.Data.Configure(PlayerData)
Twill.Lifecycle.SetPlayerGate(Twill.Data.Gate)
Twill.Lifecycle.Start(ServerScriptService.Services)
```

## 5. Write the owner of the coins

Put all coin deductions behind `CoinService.Spend`. It rejects negative,
fractional, or `NaN` amounts so callers can never turn a purchase into a grant.

```luau title="ServerScriptService/Services/CoinService"
-- // VARIABLES // --

-- [ Modules ] --
local Twill = require("@game/ServerScriptService/Twill")

local CoinService = {}

-- // FUNCTIONS // --

--[[
	Takes coins from a player. Nothing changes when the player cannot pay.

	@param player Player -- The player who pays
	@param amount number -- A whole number of coins, zero or more
	@return boolean -- True when the coins were taken
]]
function CoinService.Spend(player: Player, amount: number): boolean
	if amount ~= amount or amount < 0 or amount % 1 ~= 0 then
		return false
	end

	local data = Twill.Data.Get(player)
	if not data or data.Coins < amount then
		return false
	end

	data.Coins -= amount
	return true
end

-- // INITIALIZATION // --

return CoinService
```

## 6. Write the shop

Keep server-only pricing logic under `ServerScriptService/Modules/Shop`, then
wire request handling in `ShopService`. Clients cannot read `Modules`, so
pricing rules stay private.

### Private pricing module

`Pricing.Quote` takes plain values and returns a number without touching any
service, making it easy to unit test.

```luau title="ServerScriptService/Modules/Shop/Pricing"
-- // VARIABLES // --

-- [ Configuration ] --
local REPEAT_GROWTH = 0.1

local Pricing = {}

-- // FUNCTIONS // --

--[[
	Returns what the next copy of an item costs a player who holds the given items.

	@param basePrice number -- The catalogue price of the item
	@param held {string} -- The item ids the player holds
	@param itemId string -- The item being priced
	@return number -- The whole price to charge
]]
function Pricing.Quote(basePrice: number, held: { string }, itemId: string): number
	local copies = 0
	for _, heldId in held do
		if heldId == itemId then
			copies += 1
		end
	end

	return math.floor(basePrice * (1 + copies * REPEAT_GROWTH))
end

-- // INITIALIZATION // --

return Pricing
```

### Shop service entry

`ShopService` validates the item, player readiness, and inventory capacity
before charging coins, fetching `CoinService` in `Start` to follow
[R5](/architecture/rules/#r5-entries-never-require-each-other).

```luau title="ServerScriptService/Services/ShopService"
-- // VARIABLES // --

-- [ Services ] --
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")

-- [ Modules ] --
local Twill = require("@game/ServerScriptService/Twill")
local Pricing = require(ServerScriptService.Modules.Shop.Pricing)
local Remotes = require(ReplicatedStorage.Shared.Remotes.Shop)
local ShopCatalog = require(ReplicatedStorage.Shared.ShopCatalog)

-- [ Configuration ] --
local MAX_ITEMS = 200
local BUYS_PER_SECOND = 2

-- [ State Management ] --
local CoinService: typeof(require(script.Parent.CoinService))

local ShopService = {}

-- // FUNCTIONS // --

--[[
	Answers a caller who was refused before the purchase was looked at.

	@return boolean -- Always false
	@return string -- The reason shown to the player
]]
local function refuse(): (boolean, string)
	return false, "slow down"
end

--[[
	Sells one item to a player who asked for it.

	@param player Player -- The player who asked
	@param itemId string -- The item they named
	@return boolean -- True when the item was sold
	@return string -- What happened, for the player to read
]]
local function onBuy(player: Player, itemId: string): (boolean, string)
	local item = ShopCatalog[itemId]
	if not item then
		return false, "no such item"
	end

	local data = Twill.Data.Get(player)
	if not data then
		return false, "not ready"
	end

	if #data.Items >= MAX_ITEMS then
		return false, "no room"
	end

	local price = Pricing.Quote(item.Price, data.Items, itemId)
	if not CoinService.Spend(player, price) then
		return false, "not enough coins"
	end

	table.insert(data.Items, itemId)
	return true, `bought {itemId} for {price}`
end

--[[
	Opens the shop to requests from clients.
]]
function ShopService.Start()
	CoinService = Twill.Lifecycle.Get("CoinService")

	Twill.Net.Handle(Remotes.BuyItem, onBuy, {
		Rate = BUYS_PER_SECOND,
		Schema = { { "string", 1, 32 } },
		Reject = refuse,
	})
end

-- // INITIALIZATION // --

return ShopService
```

Nothing yields between `CoinService.Spend` and `table.insert`, and `Rate` plus
`Schema` block floods and empty ids before `onBuy` runs.

## 7. Write the controller

Split display formatting into `Client/Modules/Shop/ShopView` and handle world
prompts in `ShopController`. The controller shows server-replicated coins and
sends requests without deciding outcomes.

```luau title="ReplicatedStorage/Client/Modules/Shop/ShopView"
-- // VARIABLES // --

local ShopView = {}

-- // FUNCTIONS // --

--[[
	Returns the line that tells a player how many coins they hold.

	@param coins number? -- The player's coins, or nil before they arrive
	@return string -- The line to show
]]
function ShopView.Describe(coins: number?): string
	return `Coins: {coins or 0}`
end

-- // INITIALIZATION // --

return ShopView
```

```luau title="ReplicatedStorage/Client/Controllers/ShopController"
-- // VARIABLES // --

-- [ Services ] --
local ReplicatedStorage = game:GetService("ReplicatedStorage")

-- [ Modules ] --
local Twill = require("@game/ReplicatedStorage/Twill")
local Remotes = require(ReplicatedStorage.Shared.Remotes.Shop)
local ShopView = require(ReplicatedStorage.Client.Modules.Shop.ShopView)

-- [ Configuration ] --
local PROMPT_TAG = "ShopPrompt"
local ITEM_ATTRIBUTE = "ItemId"

local ShopController = {}

-- // FUNCTIONS // --

--[[
	Shows the player's coins each time the server sends a different amount.

	@param coins number? -- The amount the server sent
]]
local function onCoinsChanged(coins: number?)
	print(ShopView.Describe(coins))
end

--[[
	Asks the server to sell one item to this player, then shows the answer.

	@param itemId string -- An id from the shop catalogue
]]
local function buy(itemId: string)
	local _, message = Remotes.BuyItem:Ask(itemId)
	print(message or "the shop did not answer")
end

--[[
	Makes one prompt in the world ask for the item it names.

	@param prompt Instance -- The tagged instance
	@param bag any -- Closes when the instance leaves or loses its tag
]]
local function onPromptAdded(prompt: Instance, bag: any)
	local itemId = prompt:GetAttribute(ITEM_ATTRIBUTE)
	if not prompt:IsA("ProximityPrompt") or type(itemId) ~= "string" then
		return
	end

	bag:Connect(prompt.Triggered, function()
		buy(itemId)
	end)
end

--[[
	Begins following the state the shop shows and the prompts that sell.
]]
function ShopController.Start()
	Twill.Replication.Subscribe("Data.Coins", onCoinsChanged)
	Twill.Watch.Tagged(PROMPT_TAG, onPromptAdded)
end

-- // INITIALIZATION // --

return ShopController
```

Each `Triggered` connection enters the bag supplied by `Watch.Tagged`, so it
cleans up when the prompt leaves or loses its tag.

## 8. Bind the world, check, and play

1. Add a `ProximityPrompt` to a part in `Workspace`.
2. Tag it `ShopPrompt` and add a string attribute `ItemId` set to `Potion`.
3. Record `ShopPrompt` and `ItemId` under `WORLD CONTRACT` in `README`.
4. Run the [check](/architecture/check-a-project/) and confirm zero findings.
5. In the **Test** tab, start a local server with two players.

Each client prints its own coins and server responses when its player triggers
the prompt:

```text
Coins: 100
bought Potion for 10
Coins: 90
bought Potion for 11
Coins: 79
```

The second potion costs `11` because `Pricing` counts copies held, and one
player's purchase leaves the other player's state unchanged.

## What stays untouched

- `StarterPlayerScripts/Client` needs no edits when adding features.
- `ServerScriptService/Main` changes once to read `PlayerData`, then stays
  fixed.
- No files belonging to any other feature were edited.
