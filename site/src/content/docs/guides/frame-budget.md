---
title: Spread work across frames
description: Repeat work on an interval, delay it, and walk large lists without stalling a frame
---

Use [`Loop`](/reference/loop/) when repeating timers, cancellable delays, or
large per-frame array updates cause frame spikes. Instead of updating a hundred
items in one frame, `Loop.Stagger` processes a fixed slice per frame so total
CPU work stays spread out.

## Before you start

- Read [Write a service](/core-guides/services/) for `Start` and `OnPlayerReady`
  lifecycle hooks.
- Read [Clean up connections and instances](/core-guides/cleanup-and-lifetimes/)
  for how bags cancel handles.
- Keep the [`Loop`](/reference/loop/) reference open for exact signatures and
  defaults.

:::caution[Pass the right owner bag to avoid leaks]
Omitting the final `owner` argument attaches the loop to `Scope.Framework()`,
which runs until the server shuts down. A per-player loop owned by the
framework keeps running after that player leaves and slows the server down over
time. Pass `bag` or `Twill.Scope.Player(player)` for player work.
:::

## Steps

1. **Choose the owner bag for the work.**

   Every `Loop` call returns a handle with `Destroy` and registers cleanup in
   the bag passed last.

   ```luau
   local Twill = require("@game/ServerScriptService/Twill")

   -- Ends when the player leaves.
   Twill.Loop.Every(1, onTick, Twill.Scope.Player(player))

   -- Ends when the server shuts down.
   Twill.Loop.Every(1, onTick)
   ```

2. **Run timed work with `Loop.Every` using `elapsed`.**

   When a frame overshoots an interval, `Loop.Every` fires once rather than
   firing twice to catch up, and passes the actual `elapsed` seconds. Multiply
   rates by `elapsed` so a busy frame never skews totals. Player data saves on
   its own, so do not build a save loop here.

   ```luau
   local Players = game:GetService("Players")

   function IncomeService.Start()
   	Twill.Loop.Every(1, function(elapsed)
   		for _, player in Players:GetPlayers() do
   			local data = Twill.Data.Get(player)

   			if data then
   				data.Coins += math.floor(INCOME_PER_SECOND * elapsed)
   			end
   		end
   	end)
   end
   ```

3. **Schedule cancellable one-off work with `Loop.After`.**

   If the owner bag closes before the delay expires, `Loop.After` cancels the
   callback automatically.

   ```luau
   function RoundService.Start()
   	Twill.Loop.After(5, function()
   		beginRound()
   	end, Twill.Scope.Framework())
   end
   ```

4. **Walk large arrays over multiple frames with `Loop.Stagger`.**

   `Loop.Stagger` reads the live array on each `Heartbeat` and processes up to
   `perFrame` entries per frame, wrapping around continuously. You can add or
   remove items in `pets` without restarting the walk.

   ```luau
   local pets: { Model } = {}

   function PetService.Start()
   	-- 20 per frame touches 100 pets once every 5 frames.
   	Twill.Loop.Stagger(pets, 20, function(pet, index)
   		followOwner(pet)
   	end)
   end
   ```

   Choose `perFrame` from how stale an entry may be:

   | `perFrame` | Effect |
   | --- | --- |
   | Higher | Each entry updates sooner; each frame costs more |
   | Lower | Cheaper frames; longer between visits to an entry |

   Use `Stagger` for position checks, distance sweeps, and background updates.
   Keep player-triggered actions on the events that triggered them.

5. **Use `Loop.Until` only when no signal exists.**

   :::caution[Polling is a cost, not a fallback]
   Use `GetAttributeChangedSignal`, `GetPropertyChangedSignal`, `Watch.Tagged`,
   or `Replication.WaitFor` whenever an event exists. Reach for `Loop.Until`
   only when state offers no signal to wait on.
   :::

   `Loop.Until` tests the predicate immediately, polls at `poll` (default `0.1`
   seconds), and returns `false` if `timeout` (default `10` seconds) expires.
   For network readiness, use `Net.OnReady` instead:

   ```luau
   local ready = Twill.Loop.Until(function()
   	return roundHasStarted
   end, 30)

   if not ready then
   	logger:Warn("the round never started")
   	return
   end
   ```

   ```luau
   Twill.Net.OnReady(function()
   	remote:Fire("ready")
   end)
   ```

6. **Match the workload to the right tool.**

   | Situation | Use |
   | --- | --- |
   | Work on a schedule | `Loop.Every` |
   | Work once, later, cancellable | `Loop.After` |
   | Array too large for one frame | `Loop.Stagger` |
   | Condition with a signal | The signal |
   | Condition with no signal | `Loop.Until` |

## Verify it works

1. In a Studio playtest or server Command Bar, start a `Loop.Stagger` over a
   100-item table at `20` items per frame and print the frame number on every
   20th item.
2. Confirm Output shows 20 items processed per `Heartbeat` and all 100 items
   covered over 5 frames.
3. Destroy the returned handle (`handle:Destroy()`) or close its owner bag and
   confirm the prints stop immediately.
