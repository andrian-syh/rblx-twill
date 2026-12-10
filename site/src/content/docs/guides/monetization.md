---
title: Sell products and passes
description: Grant a developer product exactly once, and check a pass without burning web quota
---

Use [`Monetization`](/reference/monetization/) to grant developer products
idempotently and cache game pass ownership per session. Granting too eagerly
pays twice on a redelivered receipt; returning `PurchaseGranted` before the
save lands loses the reward if the server crashes mid-save.

Prerequisites: [`Data`](/reference/data/) must be configured. `Monetization`
stores the last fifty granted purchase ids in `__twillPurchases` inside each
player's profile so idempotency survives server restarts.

## Handle a developer product

Register one handler per product id during `Init`. A second registration for the
same product id throws an error rather than replacing the first.

:::caution[A handler must not yield]
`Monetization.HandleProduct` runs inside `Data.Transact`. A handler that yields
is cancelled and rolled back, leaving the receipt as `NotProcessedYet` so it
fails again on every retry. Mutate `data` synchronously and queue yielding or
external work with `Data.Defer`, which runs only after the transaction holds.
:::

```luau title="ServerScriptService/Services/ShopService"
local Twill = require("@game/ServerScriptService/Twill")

local ShopService = {}

function ShopService.Init()
	Twill.Monetization.HandleProduct(1234567, function(player, data)
		data.Coins += 1000

		-- Deferred side effects run only if the transaction and validation hold.
		Twill.Data.Defer(player, function()
			sendPurchaseWebhook(player.UserId, 1234567)
		end)
	end)

	Twill.Monetization.HandleProduct(1234568, function(player, data)
		table.insert(data.Inventory, "starter_pack")
	end)
end

return ShopService
```

`Monetization` writes the reward and the purchase id in one transaction, waits
for `Data.SaveNow` to confirm the write landed, and returns `PurchaseGranted`
only after confirmation.

## What you no longer have to write

**Do not assign `ProcessReceipt` yourself.** `MarketplaceService.ProcessReceipt`
allows one callback per server. Requiring `Monetization` owns that assignment
and routes receipts to your registered handlers. Configuring `Admin` with
Twill's commands no longer overrides `ProcessReceipt`, because the `pass`
command loads `Monetization` lazily only when invoked.

**Do not write your own duplicate check.** Roblox redelivers receipts until it
receives `PurchaseGranted`. `Monetization` records granted ids in the player's
saved data in the same transaction as the reward and answers duplicates without
paying again.

**Do not return `PurchaseGranted` yourself.** Any failure returns
`NotProcessedYet` so Roblox retries later.

## Handlers may fail

A handler that throws, yields, or leaves data failing `Validate` rolls back
every change it made and returns `NotProcessedYet`.

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Monetization.HandleProduct(1234569, function(player, data)
	local pet = Catalog.Pets[currentOffer]

	-- Fail the receipt so Roblox retries rather than granting nil.
	assert(pet, "no offer active")

	table.insert(data.Pets, pet.Id)
end)
```

## Check a pass

```luau
local Twill = require("@game/ServerScriptService/Twill")

if Twill.Monetization.OwnsPass(player, 7654321) then
	multiplier *= 2
end
```

The result is cached for the rest of the player's session to save web quota.
The first check per player and pass yields; later checks do not. Failed checks
return `false` and are not cached, so subsequent calls retry.

### A pass bought during play

`Monetization` listens to `PromptGamePassPurchaseFinished` and updates the
session cache automatically when a player buys a pass in-server.

Call `ForgetPasses` when ownership changes outside the running server:

```luau
local Twill = require("@game/ServerScriptService/Twill")

-- Forget one pass, or omit the id to clear every cached pass for that player.
Twill.Monetization.ForgetPasses(player, 7654321)
```

## Test it

Purchases cannot be simulated completely offline. Publish to a private test
place, buy the product with a test account, and verify:

1. The reward lands in `data` and survives a rejoin.
2. Buying the product twice grants twice, while a redelivered receipt grants
   once.
3. Stopping the server before the save confirms causes Roblox to redeliver the
   receipt on rejoin without paying twice if the write had already landed.
