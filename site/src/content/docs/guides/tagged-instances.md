---
title: Bind behaviour to tagged instances
description: Attach code to instances by tag, so moving or renaming a folder cannot break it
---

Use [`Watch`](/reference/watch/) to bind server or client behaviour to world
instances such as killbricks, doors, and vendors by `CollectionService` tag.
Because behaviour binds to the tag rather than a folder path, moving or renaming
a folder in `Workspace` cannot break your code.

## Before you start

- Read [Write a service](/core-guides/services/) to see where `Start` and
  `OnPlayerReady` run.
- Read [Clean up connections and instances](/core-guides/cleanup-and-lifetimes/)
  to see how cleanup bags close.
- Keep the [`Watch`](/reference/watch/) reference open for all three watch
  helpers.

## Why manual sweeps miss instances

Sweeping a folder before connecting misses anything that arrives during the
sweep. Connecting first without tracking what you saw fires twice for anything
that arrives under Roblox's deferred signal behaviour.

`Watch` connects first, records each seen instance, and sweeps existing members
second, so every member runs once. If a callback raises, `Watch` logs an error
with its traceback and continues to the rest of the set.

:::caution[Bind world-wide tags in Start, not OnPlayerReady]
Calling `Watch.Tagged` inside `OnPlayerReady` registers a fresh watcher for
every player who joins. Ten players on the server means ten `Touched`
connections on the same killbrick. Bind world-wide tags once in `Start`, and
pass a player or round bag only when the behaviour belongs to that player or
round.
:::

## Steps

1. **Tag the instances.**

   Apply the tag in Studio's Tag Editor or from code:

   ```luau
   local CollectionService = game:GetService("CollectionService")

   CollectionService:AddTag(part, "Killbrick")
   ```

2. **Watch the tag in a service and bind cleanup to the instance bag.**

   `Watch.Tagged` passes each tagged instance and a per-instance bag. That bag
   closes when the instance loses the tag or leaves the game, disconnecting
   everything inside it.

   ```luau title="ServerScriptService/Services/HazardService"
   local Twill = require("@game/ServerScriptService/Twill")

   local HazardService = {}

   function HazardService.Start()
   	Twill.Watch.Tagged("Killbrick", function(part, bag)
   		bag:Connect(part.Touched, function(hit)
   			local model = hit.Parent
   			local humanoid = model
   				and model:FindFirstChildOfClass("Humanoid")

   			if humanoid then
   				humanoid.Health = 0
   			end
   		end)
   	end)
   end

   return HazardService
   ```

3. **Configure each instance with attributes.**

   Tags state what an instance is; attributes state how that instance behaves.
   Bind created instances and `GetAttributeChangedSignal` listeners to the same
   `bag` so live edits apply and disappear with the tag.

   ```luau
   Twill.Watch.Tagged("Vendor", function(vendor, bag)
   	local stock = vendor:GetAttribute("Stock") or "general"

   	local prompt = Instance.new("ProximityPrompt")
   	prompt.ActionText = `Browse {stock}`
   	prompt.Parent = vendor

   	bag:Add(prompt)
   	bag:Connect(prompt.Triggered, function(player)
   		openShop(player, stock)
   	end)

   	bag:Connect(vendor:GetAttributeChangedSignal("Stock"), function()
   		stock = vendor:GetAttribute("Stock") or "general"
   		prompt.ActionText = `Browse {stock}`
   	end)
   end)
   ```

4. **Pick the owner bag and the matching watch helper.**

   Passing a bag as the final argument binds the watcher itself to that
   lifetime. Omit the owner bag for server-wide systems so the watcher belongs
   to [`Scope.Framework()`](/reference/scope/#scopeframework).

   ```luau
   -- Belongs to the session. Runs once for the whole server.
   Twill.Watch.Tagged("Killbrick", onKillbrick)

   -- Belongs to one player. Closes every bag it opened when they leave.
   function ArenaService.OnPlayerReady(player, data, bag)
   	Twill.Watch.Tagged("ArenaDoor", onDoor, bag)
   end
   ```

   Use `Watch.Children` for direct children of one container and
   `Watch.Players` in non-service modules that cannot use `OnPlayerReady`.
   Inside a service, `OnPlayerReady` is the better fit because it waits for
   player data.

   | Call | Follows |
   | --- | --- |
   | `Watch.Tagged(tag, onAdded, owner?)` | Everything carrying a tag |
   | `Watch.Players(onAdded, owner?)` | Everyone on the server |
   | `Watch.Children(parent, onAdded, owner?)` | Direct children of one instance |

5. **Disable instances by removing the tag or destroying the binding.**

   Removing a tag closes that instance's bag without extra bookkeeping. Calling
   `binding:Destroy()` ends the whole watcher and closes every bag it opened.

   ```luau
   -- Releases every connection and instance added for this part.
   CollectionService:RemoveTag(part, "Killbrick")
   ```

## Verify it works

1. Start a Studio playtest and verify an existing tagged `Killbrick` kills your
   character on touch.
2. In the server Command Bar, clone a second part, call
   `CollectionService:AddTag(part, "Killbrick")`, and touch it to confirm new
   arrivals bind automatically.
3. Call `CollectionService:RemoveTag(part, "Killbrick")` and touch the part
   again to confirm your character stays alive and Output stays clean.
