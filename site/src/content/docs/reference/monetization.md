---
title: Monetization
description: Developer products and passes, handled once and safely
---

```luau
local Monetization = require("@game/ServerScriptService/Twill/Monetization")

Monetization.HandleProduct(1234567, function(player, data)
	data.Coins += 1000
end)
```

**Server only.** Requiring this from a client fails at the require.

Requires [`Data`](/reference/data/). For the workflow and how to test it, see
[Sell products and passes](/guides/monetization/).

## Receipt handling

`MarketplaceService.ProcessReceipt` can only be assigned once per server. Two
systems that both assign it overwrite one another, so the earlier handler
stops granting purchases. `Monetization` owns that assignment and routes each
receipt to the handler registered for its product.

Roblox redelivers a receipt until told the purchase was granted. Granted
purchase ids are saved inside the player's own data in the same write as the
reward, and a receipt already in that list is not granted again.

`PurchaseGranted` is returned only once the save is confirmed. If the purchase
id is already recorded but was not confirmed saved, `Process` still waits for
`Data.SaveNow` before answering `PurchaseGranted`.

## When a receipt is not granted

Anything that goes wrong returns `NotProcessedYet`, asking Roblox to retry
later.

| Situation | What is written |
| :--- | :--- |
| The buyer is not on this server | Nothing. |
| No handler is registered for the product | A `Warn` naming the product. |
| Their data has not loaded | Nothing. |
| Handler threw, yielded, or failed `Validate` | An `Error` naming product, player, and reason. |
| The save was not confirmed within 30 seconds | A `Warn` naming the purchase. |

A grant that succeeds is logged at `Info`.

## Reserved storage

Granted purchase ids live in the player's profile under `__twillPurchases`,
alongside Twill's other bookkeeping. Do not use the `__twill` prefix for game
fields or clear it.

The list keeps the last 50 purchase ids and drops the oldest past that, so a
profile does not grow without bound. A receipt redelivered after 50 newer
purchases by the same player would be granted again; Roblox retries unanswered
receipts within minutes rather than across 50 purchases.

## Passes bought mid-session

This module listens to `PromptGamePassPurchaseFinished` and updates its
session cache when a purchase completes, so a pass bought during play turns on
without a rejoin.

`ForgetPasses` clears cached entries when ownership changes outside the running
server.

## API

### `Monetization.HandleProduct`

`[Server]`

Registers what a developer product gives.

```luau
function Monetization.HandleProduct(productId: number, grant: Grant)

export type Grant = (player: Player, data: any, receipt: any) -> ()
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `productId` | `number` | The product's id. |
| `grant` | `Grant` | Receives the player, their live data table, and the raw receipt. |

Throws when `productId` is not a number, `grant` is not a function, or that
product already has a handler.

The handler writes the reward into `data` only. It runs inside
[`Data.Transact`](/reference/data/#datatransact), so the reward and purchase
record are kept together or not at all. The handler must not yield; a handler
that throws, yields, or leaves data failing `Validate` undoes every write. Put
yielding follow-up work inside `Data.Defer`, which runs once the reward is kept.

### `Monetization.Process`

`[Server]`

Answers one receipt.

```luau
function Monetization.Process(receipt: any): Enum.ProductPurchaseDecision
```

**Returns**

`Enum.ProductPurchaseDecision` - `PurchaseGranted` once saved,
`NotProcessedYet` otherwise. Yields.

`Monetization` already binds `ProcessReceipt`, so callers do not need this in
production. It exists for tests and manual receipt replay, and it still grants
at most once.

### `Monetization.OwnsPass`

`[Server]`

Reports whether a player owns a pass.

```luau
function Monetization.OwnsPass(player: Player, passId: number): boolean
```

**Returns**

`boolean` - `true` when they own it. Yields on the first call per player and
pass.

Throws when given anything other than a `Player` and a pass id.

Answers are cached for the session and cleared through
[`Scope.Player`](/reference/scope/). A failed check returns `false` without
caching it, so the next call asks the platform again.

### `Monetization.ForgetPasses`

`[Server]`

Forgets cached pass ownership for a player.

```luau
function Monetization.ForgetPasses(player: Player, passId: number?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | The player to forget. |
| `passId` | `number?` | One pass, or every pass for that player when omitted. |

Throws when given anything other than a `Player` and an optional number.

The next `OwnsPass` queries the platform again. The
[`pass` command](/reference/admin/#pass) exposes both `OwnsPass` and
`ForgetPasses` in the console.

## Limits

| Limit | Value |
| :--- | ---: |
| Purchase ids kept per player | 50 |
| Wait for a save to confirm | 30 seconds |
| Handlers per product | 1 |
