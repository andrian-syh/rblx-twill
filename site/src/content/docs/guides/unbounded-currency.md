---
title: Count past the number limit
description: Hold a currency that grows without ceiling, and keep it exact through a save
---

A Luau number stores whole integers exactly up to about nine quadrillion
(`2^53`). Past that point, arithmetic and DataStore round trips round numbers
down, so coins stop increasing by small amounts. Use
[`BigNumber`](/reference/bignumber/)
for compounding currencies that must stay exact at any magnitude.

Prerequisites: [`Data`](/reference/data/) for saving player profiles and
[`Replication`](/reference/replication/) if displaying the currency on clients.

## Decide before you ship

Migrating a live currency from a number to `BigNumber` touches every reader and
requires handling both shapes during rollout. Choose upfront: compounding
currencies with multipliers, rebirths, or offline earnings belong in
`BigNumber`; simple counters like wins do not.

## Store it

`BigNumber.new` returns plain table data with no metatable, so it survives
DataStore serialisation intact.

```luau title="ServerScriptService/Main"
local Twill = require("@game/ServerScriptService/Twill")

Twill.Data.Configure({
	Store = "PlayerData",
	Template = {
		-- Plain table of limbs and signum; survives DataStore saves as-is.
		Coins = Twill.BigNumber.new(0),
		Wins = 0,
	},
})
```

## Spend and earn

Every operation is a function call that returns a fresh `BigNumber` value.

:::danger[Guard the spend before making it]
`BigNumber.Subtract` allows negative results and throws no error and performs
no clamping. Always check `BigNumber.LessThan` before subtracting so a purchase
never leaves a player with a negative balance.
:::

```luau
local Twill = require("@game/ServerScriptService/Twill")

local function tryBuy(data, price)
	-- Use LessThan rather than `<`, because stored values carry no metatable.
	if Twill.BigNumber.LessThan(data.Coins, price) then
		return false
	end

	data.Coins = Twill.BigNumber.Subtract(data.Coins, price)

	return true
end
```

## Why not operators

A stored `BigNumber` is a plain table without a metatable. Metatables do not
survive DataStore round trips, so `a + b` can pass in Studio when never loaded
from storage and then fail on first read for returning players. Calling
`BigNumber` functions works identically before and after saving.

## Show it

```luau title="ReplicatedStorage/Client/Controllers/CoinHudController"
local Twill = require("@game/ReplicatedStorage/Twill")

Twill.Replication.Subscribe("Data.Coins", function(coins)
	if not coins then
		return
	end

	label.Text = Twill.BigNumber.Format(coins)
end)
```

`Format` abbreviates values with suffixes for HUD labels. `ToString` outputs
every exact digit when storing or exporting text.

## Ranking it

The Roblox player list sorts `IntValue` and `NumberValue` only, so a
`BigNumber` formats cleanly in `leaderstats` but does not sort.

:::caution[`ToNumber` is a display tool, not a storage one]
`ToNumber` loses precision past `2^53` and returns `math.huge` beyond double
range. Use it only for ratios, progress bars, or sorting approximations, and
never write the result back into saved currency data.
:::

Where ranking matters, store a clamped plain number beside the exact `BigNumber`
and bind that for sorting:

```luau
-- Keep data.Coins as the exact balance; use CoinsRank only for sorting.
data.Stats.CoinsRank = math.min(Twill.BigNumber.ToNumber(data.Coins), 2^53 - 1)
```

The same rule applies to `OrderedDataStore` and `Twill.Board`, which accept
whole numbers below `2^53` only.

## Migrating a live currency

If a currency already shipped as a plain number, convert it inside `Migrations`
and use `BigNumber.is` to distinguish shapes:

```luau
Migrations = {
	[2] = function(data)
		-- Runs once per profile on load before services read it.
		if not Twill.BigNumber.is(data.Coins) then
			data.Coins = Twill.BigNumber.new(data.Coins or 0)
		end
	end,
}
```

Bump `Version` alongside the migration. Profiles already at the target version
skip the step, so leaving the migration in place is safe.

## Bound anything a player influences

```luau
-- Clamp player-supplied exponents before calling Power.
local power = math.clamp(requested, 1, 8)

data.Coins = Twill.BigNumber.Power(data.Coins, Twill.BigNumber.new(power))
```

`Power` scales memory allocation as well as magnitude. Addition and
multiplication grow proportional to operand size, whereas an unbounded exponent
lets a caller exhaust memory in one call.

## Verify it works

1. Run a test in Studio calling `Twill.BigNumber.new("1000000000000000000")`
   and adding `Twill.BigNumber.new(1)`.
2. Confirm `Twill.BigNumber.ToString` returns `"1000000000000000001"` rather
   than rounding to `"1000000000000000000"`.
3. Call `tryBuy` with a price above the balance and confirm it returns `false`
   without changing `data.Coins`.
