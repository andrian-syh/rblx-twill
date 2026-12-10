---
title: Wallet
description: Currencies a player holds, which never go below zero or past their ceiling
---

```luau
local Wallet = require("@game/ServerScriptService/Twill").Kits.Wallet

Wallet.Configure({ Currencies = { Coins = {}, Gems = { Max = 100000 } } })
local paid, reason = Wallet.Spend(player, "Coins", 250, "Shop")
```

Wallet ships inside Twill and loads only when required. It requires
[`Data`](/reference/data/) configured and keeps each player's balances in their
saved data.

## Currencies and ceilings

| Half | Holds |
| :--- | :--- |
| `ReplicatedStorage.Twill.Kits.Wallet` | Client reads of its own balances. |
| `ServerScriptService.Twill.Kits.Wallet` | All mutations, with `Balances` inside it. |

The kit declares no remotes. A client asks through a remote of your own, and
your server handler decides before calling the kit.

| Currency | Balance is | Ceiling | Amounts taken |
| :--- | :--- | :--- | :--- |
| Ordinary | A whole number. | `Max`, or 2^53 when left out. | A whole number. |
| `Big = true` | A [`BigNumber`](/reference/bignumber/), exact at any size. | `Max`, or none when left out. | A whole number, a string of digits, or a `BigNumber`. |

2^53 is the largest whole number Luau holds exactly; past it, adding 1 changes
nothing. Use `Big` for unbounded currencies, and see
[Count past the number limit](/guides/unbounded-currency/) for display options.

A saved number under a currency later marked `Big` still reads and turns into
a `BigNumber` on its next change.

## Changes are whole or refused

Every change checks itself against live data before writing. A change that
cannot finish in full returns `false` and a reason, leaving the balance as it
was.

| Asked for | Result |
| :--- | :--- |
| Spending more than the balance | Refused. The balance never goes below zero. |
| Adding past the currency's ceiling | Refused. Nothing is added, so nothing is dropped unseen. |
| An amount that is zero, negative, fractional, or not a number | Refused. |
| A currency that was not configured | Refused. |

No call yields. Spend and grant together inside
[`Data.Transact`](/reference/data/#datatransact) so a failed grant undoes the
spend:

```luau
local bought, reason = Data.Transact(player, function()
	assert(Wallet.Spend(player, "Coins", 250, "Shop"))
	assert(Inventory.Add(player, "Sword"))
end)
```

## Saved data, tracking, and trading

Balances live under `Wallet` in the player's data, one field per currency. Put
starting balances in the template, list `Wallet` under `Replicate` for client
reads, and pass `Wallet.Check` as `Validate`:

```luau
Data.Configure({
	Store = "PlayerData",
	Template = { Wallet = { Coins = 100 } },
	Replicate = { "Wallet" },
	Validate = Wallet.Check,
})
```

A currency removed from configuration stays in saved data untouched.

`Add` and `Spend` take an optional `reason`. A currency with `Track = true`
reports each committed earn and spend to the Roblox economy dashboard using
that reason (defaulting to `Gameplay`). Standard reasons include `IAP`, `Shop`,
`Gameplay`, `ContextualPurchase`, `TimedReward`, and `Onboarding`. `Set` and
undone transactions are never reported; the dashboard tracks up to 5 currencies
on published places only.

`Wallet.Kind` describes a currency to the [Trade kit](/kits/trade/), honouring
its ceiling and skipping currencies with `Tradeable = false`:

```luau
Trade.Configure({
	Kinds = { Coins = Wallet.Kind("Coins") },
})
```

## The client

```luau
local Wallet = require("@game/ReplicatedStorage/Twill").Kits.Wallet

Wallet.Observe("Coins", function(balance)
	label.Text = tostring(balance)
end, bag)
```

The client half reads the copy arriving with the player's replicated data and
changes nothing.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Wallet.Configure` | `[Server]` | nothing | Sets up currencies and ceilings. |
| `Wallet.Add` | `[Server]` | `(boolean, string?)` | Adds to a balance. |
| `Wallet.Spend` | `[Server]` | `(boolean, string?)` | Spends from a balance. |
| `Wallet.Set` | `[Server]` | `(boolean, string?)` | Sets a balance outright. |
| `Wallet.Transfer` | `[Server]` | `(boolean, string?)` | Moves currency between two players. |
| `Wallet.Get` | `[Server]` | `Balance` | Reads a player's balance. |
| `Wallet.Has` | `[Server]` | `boolean` | Checks if a balance covers an amount. |
| `Wallet.Check` | `[Server]` | `(boolean, string?)` | Validates saved balances structure. |
| `Wallet.Kind` | `[Server]` | `Kind` | Describes a currency to Trade. |
| `Wallet.OnChanged` | `[Server]` | `Signal` | Fires when a change stays. |
| `Wallet.Get` | `[Client]` | `any` | Reads this player's replicated balance. |
| `Wallet.Observe` | `[Client]` | `any` | Subscribes to replicated balance changes. |

### `Wallet.Configure`

`[Server]`

Sets up the currencies once after `Data.Configure`.

```luau
function Wallet.Configure(config: Config)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `config.Currencies` | `{ [string]: Definition }` | Required. Currency definitions keyed by name. |

Each `Definition` accepts:

| Field | Type | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `Max` | `Amount?` | 2^53, or none for `Big` | The most a player may hold. |
| `Big` | `boolean?` | `false` | Keeps the balance as a `BigNumber`. |
| `Tradeable` | `boolean?` | `true` | Whether the trade kind covers it. |
| `Track` | `boolean?` | `false` | Reports earns and spends to the economy dashboard. |

Throws on a second call, before `Data` is configured, on more than 5 tracked
currencies, or on an invalid config. A failing call changes nothing.

### `Wallet.Add`

`[Server]`

Adds to a player's balance.

```luau
function Wallet.Add(player: Player, currency: string, amount: Amount, reason: string?): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who earns it. |
| `currency` | `string` | The currency, as configured. |
| `amount` | `Amount` | How much. |
| `reason` | `string?` | Source tag for logs and economy analytics. |

**Returns**

`boolean` - `true` when it was added. `string?` - why it was not.

Throws when `reason` is neither text nor left out.

### `Wallet.Spend`

`[Server]`

Spends from a player's balance.

```luau
function Wallet.Spend(player: Player, currency: string, amount: Amount, reason: string?): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who pays. |
| `currency` | `string` | The currency, as configured. |
| `amount` | `Amount` | How much. |
| `reason` | `string?` | Sink tag for logs and economy analytics. |

**Returns**

`boolean` - `true` when it was spent. `string?` - why it was not.

Throws when `reason` is neither text nor left out.

### `Wallet.Set`

`[Server]`

Sets a player's balance outright.

```luau
function Wallet.Set(player: Player, currency: string, balance: Amount): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose balance changes. |
| `currency` | `string` | The currency, as configured. |
| `balance` | `Amount` | New balance. Zero is allowed. |

**Returns**

`boolean` - `true` when it was set. `string?` - why it was not.

Intended for tools and migrations. Never pass an unvalidated client number to
`Set`.

### `Wallet.Transfer`

`[Server]`

Moves a currency from one player to another on this server.

```luau
function Wallet.Transfer(from: Player, to: Player, currency: string, amount: Amount): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `from` | `Player` | Sender. |
| `to` | `Player` | Receiver. |
| `currency` | `string` | The currency, as configured. |
| `amount` | `Amount` | How much to move. |

**Returns**

`boolean` - `true` when it moved. `string?` - why it did not.

Both balances change together or neither does. Call
[`Data.SaveNow`](/reference/data/#datasavenow) for both players where the move
must outlive a crash.

### `Wallet.Get`

`[Server]`

Returns a player's balance of a currency.

```luau
function Wallet.Get(player: Player, currency: string): Balance
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose balance to read. |
| `currency` | `string` | The currency, as configured. |

**Returns**

`Balance` - A number, or a `BigNumber` for a big currency. Returns `0` while
data is not loaded or for an unknown currency.

### `Wallet.Has`

`[Server]`

Reports whether a player's balance covers an amount.

```luau
function Wallet.Has(player: Player, currency: string, amount: Amount): boolean
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who to check. |
| `currency` | `string` | The currency, as configured. |
| `amount` | `Amount` | Minimum required. |

**Returns**

`boolean` - `true` when the balance covers `amount`.

### `Wallet.Check`

`[Server]`

Reports whether saved balances match the kit's structure.

```luau
function Wallet.Check(data: { [string]: any }): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `data` | `{ [string]: any }` | The player data table to validate. |

**Returns**

`boolean` - `true` when every balance is a non-negative whole number.
`string?` - the first fault.

Pass it as `Validate` to `Data.Configure`, or call it from your own check.

### `Wallet.Kind`

`[Server]`

Describes a currency to the Trade kit.

```luau
function Wallet.Kind(currency: string): Kind
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `currency` | `string` | The currency, as configured. |

**Returns**

`Kind` - A kind table for `Trade.Configure`.

Throws before `Configure`, and for an unconfigured currency.

### `Wallet.OnChanged`

`[Server]`

Fires for each change that stays.

```luau
Wallet.OnChanged: Signal<(player: Player, change: Change) -> ()>
```

| Field | Meaning |
| :--- | :--- |
| `Action` | `added`, `spent`, or `set`. |
| `Currency` | The currency that changed. |
| `Amount` | How much, as passed in. |
| `Balance` | The balance afterwards. |
| `Reason` | The reason given, or `Transfer` for a transfer. |

Changes inside `Data.Transact` fire once the transaction commits, never when
undone. Trades through `Wallet.Kind` fire `Trade.OnCompleted` instead.

### Client calls

`[Client]`

| Call | Returns |
| :--- | :--- |
| `Wallet.Get(currency)` | This player's balance. `0` before anything arrived. |
| `Wallet.Observe(currency, callback, owner?)` | A subscription. The callback runs on every change. |

Each is refused on the server, where `Twill.Kits.Wallet` is the server half.

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| Largest ordinary balance or amount | 2^53 | Exact numbers |
| Digits in a big amount passed as text | 1000 | Fixed |
| Tracked currencies | 5 | Economy dashboard |
| Currency name | 64 characters, no dot | Fixed |
