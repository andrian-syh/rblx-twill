---
title: Trade
description: Trades between two players on one server that cannot duplicate or lose an item
---

```luau
local Trade = require("@game/ServerScriptService/Twill").Kits.Trade

Trade.Configure({
	Kinds = { Coins = Trade.Currency("Coins"), Pets = Trade.Unique("Pets") },
})
```

Trade ships inside Twill and loads only when required. It requires
[`Data`](/reference/data/) configured and needs nothing else from your game
except the shape of tradeable items.

## How a trade runs

| Half | Holds |
| :--- | :--- |
| `ReplicatedStorage.Twill.Kits.Trade` | Shared remotes and client calls. |
| `ServerScriptService.Twill.Kits.Trade` | All trade decisions, with `Ledger` and `Session` inside it. |

Leave both modules in place; the server half locates the client half by path.

1. One player invites another with `Request`. Invites expire after 30 seconds.
2. The target accepts with `Respond`, opening the session.
3. Each player sets their whole offer with `Offer`. Items check against live
   data before acceptance.
4. Each player locks in with `Ready`. Changing either offer clears both.
5. Once both are ready, and 3 seconds after the last change, each confirms with
   `Confirm`.
6. Once both agree, the server swaps items and saves both players.

`Ready` and `Confirm` carry the offer version last shown to the client. The
server increments that version on every offer change and rejects stale
confirmations. The client half attaches the version automatically.

The server decides every step; client calls are requests, and rejections appear
in `Notice` rather than raising errors.

The following safeguards prevent duplication and loss during the swap:

- **Every item is checked twice.** Checked at offer time and again at swap time
  against live data.
- **Neither side pays with incoming items.** Both offers verify before either
  moves.
- **Both sides give before either receives.** Full containers can swap, since
  each offer leaves before the other arrives.
- **Swaps test on copies first.** Each copy must pass `Validate` through
  [`Data.Check`](/reference/data/#datacheck), or neither player's data changes.
- **Swaps never yield.** Both tables mutate in one step; any partial failure
  restores both tables.
- **Both saves finish before release.** Neither player can trade again until
  both saves land or time out.
- **Leaving cancels open trades**, unless the swap already ran.

Because a trade updates two DataStore keys and no single write spans two keys,
both saves start together so only a server crash between them can split a trade.
Each player keeps a log of their last 20 trades for manual recovery.

## Kinds

A kind defines how a tradeable item lives in player data:

| Kind | Data shape | Id | Amount |
| :--- | :--- | :--- | :--- |
| `Trade.Currency(field)` | `data[field]` is a number. | Always `""`. | Any whole number. |
| `Trade.Stack(field)` | `data[field][id]` is a count. | The item id. | Any whole number. |
| `Trade.Unique(field)` | `data[field][id]` holds item data. | The item id. | Always `1`. |

Totals past 2^53 are refused, and unique items cannot move to a receiver who
already holds that id.

For custom storage layouts, supply your own kind table:

```luau
Trade.Configure({
	Kinds = {
		Skins = {
			Has = function(data, id)
				return data.Skins ~= nil and data.Skins[id] == true
			end,
			Take = function(data, id)
				data.Skins[id] = nil
			end,
			Give = function(data, id)
				data.Skins = data.Skins or {}
				data.Skins[id] = true
			end,
			Single = true,
		},
	},
})
```

`Has`, `Take`, and `Give` must not yield and must behave deterministically on
copies and live data. `Named = false` omits ids, and `Single = true` caps each
id at `1`.

### Showing what an item carries

Because player data replicates only to its owner, the partner's offer arrives as
kind, id, and amount. Add `Describe` to attach item metadata under `Detail`:

```luau
Describe = function(data, id)
	return data.Skins[id]
end
```

Return a copy containing only what the other player may see. `Trade.Unique` and
[`Inventory.Uniques`](/kits/inventory/#inventoryuniques) already provide
details. `Describe` must not yield, and raising sends no detail.

## Your own rules

`CanTrade` controls who may trade what. It runs on invite, accept, every offer,
and at swap time:

```luau
Trade.Configure({
	Kinds = kinds,
	CanTrade = function(first, second, firstGives, secondGives)
		if not tradingOpen then
			return false, "trading is closed for now"
		end

		for _, entry in firstGives do
			if entry.Kind == "Pets" and levelOf(first) < 10 then
				return false, "pets trade from level 10"
			end
		end

		return true
	end,
})
```

`first` is the player who sent the invite. Offers are empty lists until a trade
opens, and each list is a copy. A `CanTrade` error counts as a refusal.

- **Kill switch.** Return `false` from a flag such as a
  [`Config`](/reference/config/) value. Open trades refuse at the next offer or
  swap.
- **Paid items.** Roblox requires checking `IsPaidItemTradingAllowed` via
  `PolicyService:GetPolicyInfoForPlayerAsync` for each player when trading paid
  items or paid random item outputs. Read it once on join, treat failures as
  `false`, and block those entries in `CanTrade`.
- **Levels, daily limits, and item locks.** Enforce them inside `CanTrade` on
  the player or offer entries.

## The client

```luau
local Trade = require("@game/ReplicatedStorage/Twill").Kits.Trade

Trade.Observe(function(view)
	render(view)
end)

Trade.Request(other.UserId)
```

The replicated `View` drives the entire trade UI:

| Field | Meaning |
| :--- | :--- |
| `Invites` | Pending invites for this player, each with `From` and `Expires`. |
| `Notice` | Why the last request was turned down, cleared on next request. |
| `Session` | Open trade: `Id`, `With`, `Version`, `Mine`, `Theirs`, and `ConfirmAt`. |
| `Last` | How the last trade ended: `Outcome`, `Reason`, and `Saved`. |

`Mine` and `Theirs` hold `Entries`, `Ready`, and `Confirmed`; `Theirs` entries
include `Detail` when described. `Version` counts offer changes, and `Expires`
and `ConfirmAt` compare against `workspace:GetServerTimeNow()`.

`Outcome` is `completed`, `declined`, `cancelled`, `refused`, or `failed`.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Trade.Configure` | `[Server]` | nothing | Sets up kinds, limits, and rules. |
| `Trade.Cancel` | `[Server]` | `boolean` | Cancels a player's open trade. |
| `Trade.IsTrading` | `[Server]` | `boolean` | Reports if a player has an open trade. |
| `Trade.OnCompleted` | `[Server]` | `Signal` | Fires once per completed trade. |
| `Trade.Request` | `[Client]` | nothing | Invites a player on this server. |
| `Trade.Respond` | `[Client]` | nothing | Accepts or declines an invite. |
| `Trade.Offer` | `[Client]` | nothing | Replaces this player's whole offer. |
| `Trade.Ready` | `[Client]` | nothing | Toggles readiness for current offers. |
| `Trade.Confirm` | `[Client]` | nothing | Confirms the agreed offers. |
| `Trade.Cancel` | `[Client]` | nothing | Cancels the open trade. |
| `Trade.Get` | `[Client]` | `View?` | Returns the current trade view. |
| `Trade.Observe` | `[Client]` | `any` | Subscribes to trade view changes. |

### `Trade.Configure`

`[Server]`

Sets up trading once after `Data.Configure`.

```luau
function Trade.Configure(config: Config)
```

**Parameters**

| Name | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `Kinds` | `{ [string]: Kind }` | Required | Tradeable item kinds keyed by name. |
| `MaxEntries` | `number?` | `32` | Maximum entries per offer, up to 32. |
| `ConfirmDelay` | `number?` | `3` | Seconds after any change before confirming opens. |
| `InviteSeconds` | `number?` | `30` | How long an invite waits. |
| `Cooldown` | `number?` | `0` | Seconds after a completed trade before trading again. |
| `LogField` | `(string \| false)?` | `"TradeLog"` | Field holding each player's trade log, or `false`. |
| `CanTrade` | `((first: Player, second: Player, firstGives: { Entry }, secondGives: { Entry }) -> (boolean, string?))?` | none | [Rule check](#your-own-rules) at invite, accept, offer, and swap. |

Throws on a second call, before `Data` is configured, or on an invalid config. A
failing call changes nothing.

### `Trade.Cancel`

`[Server]`

Cancels a player's open trade from game code, such as on entering combat.

```luau
function Trade.Cancel(player: Player, reason: string?): boolean
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose open trade to cancel. |
| `reason` | `string?` | Reason shown to both players. |

**Returns**

`boolean` - `true` when a trade was cancelled.

A trade already locking in its final swap is left to finish.

### `Trade.IsTrading`

`[Server]`

Reports whether a player has a trade open, including one being completed.

```luau
function Trade.IsTrading(player: Player): boolean
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who to check. |

**Returns**

`boolean` - `true` while the player is in a trade.

### `Trade.OnCompleted`

`[Server]`

Fires once for each completed trade.

```luau
Trade.OnCompleted: Signal<(record: Completed) -> ()>
```

`Completed` holds `Id`, `First` and `Second` user ids, `FirstGave` and
`SecondGave`, and `Saved` (`false` when a save timed out; data saves on the next
write).

### Client calls

`[Client]`

| Call | Asks the server to |
| :--- | :--- |
| `Trade.Request(userId)` | Invite a player on this server. |
| `Trade.Respond(userId, accept)` | Accept or decline an invite. |
| `Trade.Offer(entries)` | Replace this player's whole offer. Each entry is `{ Kind, Id, Amount }`. |
| `Trade.Ready(ready)` | Lock this player's offer in, or out. Refused if offers changed. |
| `Trade.Confirm()` | Agree to the trade as shown. |
| `Trade.Cancel()` | Walk away from the open trade. |
| `Trade.Get()` | Nothing; returns this player's view. |
| `Trade.Observe(callback, owner?)` | Nothing; runs the callback on every view change. |

Each is refused on the server, where `Twill.Kits.Trade` is the server half.

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| Items per offer | 32 | Wire format |
| Kind name | 32 characters | Wire format |
| Item id | 64 characters | Wire format |
| Largest amount or total | 2^53 | Exact numbers |
| Invites waiting per player | 10 | Fixed |
| Trades kept in each player's record | 20 | Fixed |
| Wait for both saves | 20 seconds | Fixed |
| Asks per player, per remote | 4 per second, 8 for offers | Fixed |
