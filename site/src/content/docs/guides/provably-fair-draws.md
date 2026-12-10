---
title: Run a draw a player can audit
description: Use a cryptographic generator for anything valuable, and publish a commitment so an outcome can be checked afterwards
---

When a draw decides a paid reward, players ask two questions: whether the odds
matched what you advertised, and whether you rerolled an outcome behind the
scenes. Use [`Random`](/reference/random/) for unpredictable server-side draws
and publish a round commitment beforehand so anyone can verify the result after
reveal.

Prerequisites: [`Replication`](/reference/replication/) for publishing
commitments and revealed seeds, plus [`Chance`](/reference/chance/) if your
table uses weighted odds.

## Use the right generator

```luau title="ServerScriptService/Services/CrateService"
local Twill = require("@game/ServerScriptService/Twill")

local prize = Twill.Random.Pick(lootTable)
local code = Twill.Random.Id(16)
```

`Random` draws from a cryptographic generator, so past outcomes reveal nothing
about future draws. `math.random` is predictable from observed outputs and fits
cosmetic variety rather than paid crates or rare drops.

`Random` is server only, because an outcome drawn on a client can be chosen by
that client.

## Publish a commitment first

A commitment proves the seed existed before the draw ran.

```luau
local Twill = require("@game/ServerScriptService/Twill")

function CrateService.OpenCrate(player)
	local round = Twill.Random.Commit()

	-- Publish Commitment before drawing so the seed cannot change later.
	Twill.Replication.SetFor(player, "Crate", {
		Commitment = round.Commitment,
	})

	local prize = round:Pick(lootTable)
	grant(player, prize)

	-- Reveal the seed only after the draw and grant finish.
	Twill.Replication.SetFor(player, "Crate", {
		Commitment = round.Commitment,
		Prize = prize,
		Seed = round:Reveal(),
	})
end
```

## Let them check it

:::caution[Replay in the same order]
A round's draw stream is ordered. If the original round drew an integer and then
picked from a list, `Replay` must call `Int` and `Pick` in the exact same order
with the exact same arguments, or the reproduced result will differ.
:::

```luau
local Twill = require("@game/ServerScriptService/Twill")

local matches = Twill.Random.Verify(commitment, seed)

local replay = Twill.Random.Replay(seed)
local prize = replay:Pick(lootTable)
```

Draws use keyed Blake3 over the seed, so any Blake3 implementation reproduces
the same sequence without trusting your server code.

## Publish the loot table too

A commitment proves the draw was not rerolled; it does not prove what items
were in `lootTable`. Publish the table, version it, and keep it fixed while a
round is active.

:::caution[`Random.Shuffle` reorders in place]
Shuffling `lootTable` directly mutates the array for every later reader and
invalidates published indices. Shuffle a copy instead:

```luau
local order = Twill.Random.Shuffle(table.clone(lootTable))
```
:::

## Generate a secret

:::danger[Do not generate the secret at startup]
Calling `Random.Id(64)` during boot creates a different secret on every server
and restart, which invalidates every issued token. Run `Twill.Random.Id(64)`
once in the command bar and paste the output into a `ServerScriptService`
module. See [`Token`](/reference/token/#secrets-and-format).
:::

```luau title="ServerScriptService/Secrets"
-- Generated once via Twill.Random.Id(64) in the command bar.
return {
	TokenSecret = "replace-with-your-64-character-secret-from-Random-Id",
}
```

## Ranges

```luau
local roll = Twill.Random.Int(1, 100)
```

Both bounds are inclusive, so `Random.Int(5, 5)` returns `5`. The span
`max - min + 1` must fit in 32 bits (`4294967296` values) so rejection sampling
stays unbiased.

## Weighted odds

[`Chance`](/reference/chance/) accepts a `Random` round directly, so weighted
draws are auditable in the same way as uniform draws:

```luau
local Twill = require("@game/ServerScriptService/Twill")

local round = Twill.Random.Commit()
announce(round.Commitment)

local pool = Twill.Chance.new(round)
pool:AddItem("common", 100)
pool:AddItem("legendary", 1, 2)

local prize = pool:Next(playerLuck)

announce(round:Reveal())
```

`Random.Replay(seed)` reproduces `prize` when items are added in the same order
and `pool:Next(playerLuck)` runs at the same point in the stream.

Where a draw is sold, disclose the odds before purchase along with the effect of
any luck modifier. Calling `pool:GetProbabilities(playerLuck)` returns the
exact probability of every item at any luck value.

## Verify it works

1. Run one `Commit()` round in the server command bar, save `round.Commitment`,
   call `round:Pick(lootTable)`, and call `round:Reveal()`.
2. Confirm `Twill.Random.Verify(commitment, seed)` returns `true`.
3. Confirm `Twill.Random.Replay(seed):Pick(lootTable)` returns the same item as
   the original round.
