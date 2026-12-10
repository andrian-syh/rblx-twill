---
title: Define and serve remotes
description: Declare a remote once, serve it with metering and validation, and reply safely
---

Use this guide to declare shared remotes, enforce rate limits and argument
validation on the server, call them from clients, and audit your exposed remote
surface.

Prerequisites: complete
[Installing Twill](/getting-started/installation/),
[Write a service](/core-guides/services/),
and
[Write a controller](/core-guides/controllers/).
For the nine-step screening pipeline, byte budgets, and per-call length
framing, see
[Networking and wire format](/explanation/networking-and-wire-format/).

## Declare

Both sides require the same declaration module and get the same remote handle.

```luau title="ReplicatedStorage/Shared/Remotes"
local Net = require("@game/ReplicatedStorage/Twill/Net")
local Types = Net.Types

return {
	Emote = Net.Declare("Emote", { Types.String(32) }),
	BuyItem = Net.Declare("BuyItem", { Types.String(32) }, { Types.Boolean, Types.String(64) }),
	Aim = Net.DeclareUnreliable("Aim", { Types.Vector3F32 }),
}
```

Passing a second type array makes the remote reply, so clients can call `Ask`
or `TryAsk` and wait for the server's return values.

Redeclaring the same remote name with different types throws at load time,
which prevents one script from encoding through another script's types.

## Serve

Register the server handler during `Start`:

```luau title="ServerScriptService/Services/ShopService"
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ServerScriptService/Twill")
local Remotes = require(ReplicatedStorage.Shared.Remotes)

local ShopService = {}

function ShopService.Start()
	Twill.Net.Handle(Remotes.BuyItem, function(player, itemId)
		local data = Twill.Data.Get(player)
		if not data then
			return false, "not ready"
		end

		local price = Catalog[itemId].Price
		if data.Coins < price then
			return false, "not enough coins"
		end

		data.Coins -= price
		table.insert(data.Inventory, itemId)
		return true, "bought"
	end, {
		Rate = 4,
		Schema = { { "enum", table.unpack(Catalog.Ids) } },
		Reject = function()
			return false, "slow down"
		end,
	})
end

return ShopService
```

## Call

```luau title="client"
local bought, message = Remotes.BuyItem:Ask("sword")

Remotes.Emote:Fire("wave")
Remotes.Aim:Fire(camera.CFrame.LookVector)
```

`Ask` always settles: with the handler's reply, with the `Reject` reply, or with
`nil` when the 10-second deadline expires. Use `TryAsk` when you need to tell a
refusal, a timeout, and a `nil` reply apart:

```luau
local outcome, bought, message = Remotes.BuyItem:TryAsk("sword")
if outcome == "TimedOut" then
	showRetry()
end
```

Reliable calls made before the server sends its remote ID table are buffered up
to 64 calls per remote and flushed once connected. Call `Net.OnReady` when you
want to run code as soon as the transport connects:

```luau
local Net = require("@game/ReplicatedStorage/Twill/Net")

Net.OnReady(function()
	Remotes.Emote:Fire("wave")
end)
```

## The four layers of screening

Each layer catches what the layer above it cannot express. Put each check at
the highest layer that can answer it.

### 1. Wire types

Declarations enforce wire types before your handler runs. Sending a number
where a string was declared, or exceeding a string ceiling, is refused.

Declare tight types: `Types.String(32)` instead of `Types.String`, and
`Types.NumberVarU` instead of a float.

In server strict mode, `Net` also refuses non-finite floats (`NaN`, infinity)
and invalid UTF-8 unless a field uses `Types.Unchecked`. That prevents values
such as `-inf` or malformed strings from bypassing checks or breaking saves.

### 2. Rate

Rate metering applies to every served remote, defaulting to `20` calls/s when
omitted:

```luau
Rate = 4    -- four calls a second
Rate = 0.25 -- one call every four seconds
```

Values below `1` act as a cooldown. A separate per-player byte budget (`8000`
bytes/s, `24000` burst) weighs every message across all remotes, so batching
calls does not bypass metering.

### 3. Schema

Positional [`Schema`](/reference/schema/) rules validate lengths, numeric
ranges, enums, and nested table shapes:

```luau
Schema = {
	{ "string", 1, 40 },
	{ "integer", 1, 99 },
}
```

### 4. Validate

Use `Validate` for game-state rules such as ownership, distance, or round
state:

:::caution[Check Instance ownership in Validate]
When a remote accepts an `Instance`, wire decoding proves only that the
instance exists and matches its declared class. It does not prove the caller
may interact with it. Always verify ownership or proximity in `Validate`.
:::

```luau
Validate = function(player, itemId)
	return Catalog[itemId] ~= nil and roundIsRunning
end
```

## Two things a client cannot say

- **A player argument.** `Types.Player` is refused in `Net.Declare` argument
  lists because a client cannot choose who fired the remote. The firing
  `player` always arrives as the handler's first parameter from the engine.
- **Replies to the server.** Only clients call `Ask`; the server never waits on
  a client reply. Send client-reported events one way and treat them as claims.

## Reject is mandatory for replies

A remote declared with a response array must supply `Reject` to `Net.Handle`,
or `Handle` throws:

```text
'BuyItem' replies to the caller, so it needs a Reject option
```

Return the same shape as a normal reply so client callers see one consistent
contract:

```luau
Reject = function()
	return false, "slow down"
end
```

One-way remotes may omit `Reject`; refused calls are dropped.

## Use unreliable for replaceable updates

```luau
Aim = Net.DeclareUnreliable("Aim", { Types.Vector3F32 })
```

Use unreliable remotes for aim vectors, footsteps, or cosmetic updates where a
newer frame supersedes an older one. Never use them for purchases or state
transitions. `DeclareUnreliable` accepts no response array.

## Restrict by rank

```luau
Twill.Net.Handle(Remotes.StartRound, onStartRound, {
	MinimumRank = Ranks.Moderator,
	Reject = function()
		return false
	end,
})
```

`Net` checks `MinimumRank` on the server before deducting per-remote rate
allowance. Hiding buttons on the client with
[`Authorization`](/reference/authorization/)
is only a UI courtesy.

## Audit what a client can send

Print every declared remote and its wire signature:

```luau
for name, signature in Twill.Net.List() do
	print(name, signature)
end
```

Every declared remote is callable from any client, so review this list before
release.

## Do not send state over remotes

Remotes are for client actions and requests. Push server-owned state with
[`Replication`](/reference/replication/),
which batches diffs and prevents clients from publishing or pulling arbitrary
keys.

## Verify remotes and traffic

1. Press **Play** in Roblox Studio and trigger a remote from your client
   controller.
2. Confirm the client receives the expected reply and the server handler mutates
   state as intended.
3. Run `print(Twill.Net.GetStats())` in the Command Bar to inspect per-remote
   call counts and any `Refused` reasons (`Schema`, `Rate`, `Rank`, `Validate`).

Studio reports engine network traffic as zero, so measure live bandwidth on a
published server using
[Check what Studio cannot](/guides/live-server-checks/).
