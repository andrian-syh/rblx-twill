---
title: Replicate state to clients
description: Push server state to one player or to everyone, and read it on the other side
---

Use this guide to publish shared or per-player state from the server with
`Replication`, subscribe to keys or nested paths on the client, and control
update frequency and server-side guards.

Prerequisites: complete
[Installing Twill](/getting-started/installation/),
[Write a service](/core-guides/services/),
and
[Write a controller](/core-guides/controllers/).
For why `Replication` pushes deltas instead of snapshots and how keys are
framed, see
[Networking and wire format](/explanation/networking-and-wire-format/).

## Publish

:::caution[Use SetFor for private player data]
`Replication.Set` broadcasts to every connected client. Always use `SetFor`,
`SetPathFor`, `IncrementFor`, or `MutateFor` for state that belongs to one
player.
:::

```luau title="server"
Twill.Replication.Set("RoundEndsAt", os.time() + 120)

Twill.Replication.SetFor(player, "Loadout", loadout)
Twill.Replication.SetPathFor(player, "Loadout", "Primary", "rifle")
Twill.Replication.IncrementFor(player, "Loadout", "Ammo", -1)
```

Every publishing function has a `For` counterpart for per-player state. Values
set with `For` are sent only to that player.

## Subscribe

A client announces readiness to receive state the first time its half of
`Replication` is required. Make sure at least one client script requires
`Twill.Replication` (or `ReplicatedStorage/Twill/Replication`), or the server
will hold updates instead of sending them.

```luau title="client"
local subscription = Twill.Replication.Subscribe("Loadout.Primary", function(weapon)
	label.Text = weapon or "none"
end)

bag:Add(subscription)
```

If the key already has a value on the client, `Subscribe` runs the callback
immediately with that value, then runs again on every change. There is no
separate initial read step.

## Read without subscribing

```luau
local endsAt = Twill.Replication.Get("RoundEndsAt")
```

`Get` works on both server and client. On the client it returns the latest
received value, which can be `nil` before the first update arrives. Use
`WaitFor` when code needs to wait for a value:

```luau
local endsAt, arrived = Twill.Replication.WaitFor("RoundEndsAt", 10)
```

## Key names cannot contain dots

`Replication` splits paths at the first dot (`key.nested.field`). A key name
that contains a dot never matches a subscription:

```luau
Twill.Replication.Set("Player.Data", value) -- never matches any subscription
Twill.Replication.Set("PlayerData", value)  -- correct
```

A subscription to `"Player.Data"` looks for key `"Player"` and nested field
`"Data"`, so it waits forever.

## Change one field in a large table

```luau
Twill.Replication.SetPathFor(player, "Loadout", "Stats.Level", 5)
```

`Replication` stores a private baseline copy of what each player was last sent
and diffs against it, so mutating a nested field sends only that field.

`SetPath` and `SetPathFor` create missing intermediate tables along the path.
They return `false` if a step along the path holds a non-table value or if the
key's validator refuses the change.

## Rearrange without sending every step

Wrap multi-step updates in `Freeze` and `Unfreeze` so `Replication` computes one
combined diff at the end:

```luau
Twill.Replication.Freeze("Board")

for _, move in moves do
	Twill.Replication.SetPath("Board", move.Path, move.Value)
end

Twill.Replication.Unfreeze("Board")
```

## Slow a noisy key

Writes already batch on `Replication`'s send interval (`0.1` seconds). Use
`SetThrottle` to slow an individual high-frequency key further:

```luau
Twill.Replication.SetThrottle("Position", 0.5)
```

## Guard against your own mistakes

`SetValidator` rejects bad server writes before they replicate:

```luau
Twill.Replication.SetValidator("RoundEndsAt", function(value)
	return type(value) == "number" and value > os.time()
end)
```

Clients cannot publish to `Replication`, so validators are a server-side bug
guard rather than a security check. Clearing a key to `nil` is always allowed.

## Player data is already wired

To replicate saved player fields to their owner, list them in
[`Data.Configure`](/reference/data/)
instead of publishing them manually:

```luau
Twill.Data.Configure({
	-- ...
	Replicate = { "Coins", "Stats" },
})
```

Those fields arrive under the `"Data"` key (for example `"Data.Coins"`) as you
mutate the live profile. See
[Store and save player data](/core-guides/player-data/).

## Watch the cost

```luau
local stats = Twill.Replication.GetStats()
print(stats.Messages, stats.Keys)
```

Diffing keeps network messages small, while the per-player baseline copy is the
memory cost. Avoid replicating huge per-player tables when only a summary needs
to reach the client.

## Verify replicated updates

1. Press **Play** in Roblox Studio with both server publishing and a client
   `Subscribe` callback active.
2. Mutate the key on the server and confirm the client callback runs with the
   updated value.
3. Run `print(Twill.Replication.GetStats())` in the server Command Bar to
   confirm `Messages` and `Keys` increment after writes.
