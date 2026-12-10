---
title: Walk NPCs around the world
description: Drive one agent, chase a moving target, and scale to crowds without overloading the server
---

Use [`Navigation`](/reference/navigation/) on the server when NPCs, guards,
pets, or non-humanoid models such as drones need to pathfind around obstacles.
`Navigation` runs all active agents in one loop (ticking ten times per second)
and bounds concurrent `PathfindingService` requests under a shared budget.

## Before you start

- Read [Write a service](/core-guides/services/) for how server services boot
  and clean up.
- Read [Clean up connections and instances](/core-guides/cleanup-and-lifetimes/)
  for how bags own handles.
- Keep the [`Navigation`](/reference/navigation/) reference open for all
  `Options`, `Reason` values, and signals.

:::caution[Never call GoTo every frame]
Computing a path every `Heartbeat` queues route requests across every agent
and slows the server down. Poll moving targets on an interval such as 0.5
seconds, call `GoTo` only when the target moves past a distance threshold, and
always pass an owner bag so finished NPCs do not stay in the loop.
:::

## Steps

1. **Create an agent for a `Humanoid` model.**

   A model with a `Humanoid` uses `Humanoid:MoveTo` and `Humanoid.Jump`
   automatically. On the server, `Navigation` also claims network ownership of
   non-player NPC parts so clients cannot hijack physics.

   ```luau title="ServerScriptService/Services/GuardService"
   local Twill = require("@game/ServerScriptService/Twill")

   local GuardService = {}

   function GuardService.Start()
   	local guard = workspace.Guard
   	local agent = Twill.Navigation.new(
   		guard,
   		nil,
   		Twill.Scope.Framework()
   	)

   	agent.Arrived:Connect(function(partial)
   		agent:GoTo(pickAPost())
   	end)

   	agent.Failed:Connect(function(reason)
   		Twill.Log.new("Guard"):Warn(`gave up: {reason}`)
   		agent:GoTo(pickAPost())
   	end)

   	agent:GoTo(pickAPost())
   end

   return GuardService
   ```

2. **Chase a moving target without flooding path requests.**

   `GoTo` accepts a `Vector3`, `BasePart`, or `Model` and reads the target's
   position when the route is computed. For a fast-moving target, check its
   position every 0.5 seconds with `Loop.Every` and replan only when it leaves a
   12-stud radius around the last goal.

   ```luau
   local REPLAN_DISTANCE = 12

   local function chase(agent, target: Model, bag)
   	local asked = nil

   	Twill.Loop.Every(0.5, function()
   		local at = target:GetPivot().Position

   		if asked and (at - asked).Magnitude < REPLAN_DISTANCE then
   			return
   		end

   		asked = at
   		agent:GoTo(at)
   	end, bag)
   end
   ```

3. **Bind the agent to the bag that owns its lifetime.**

   An agent closes its connections, `Path`, and debug markers when its owner bag
   closes or when its `Model` is destroyed. Pass a player bag for pets, a round
   bag for match enemies, or
   [`Scope.Framework()`](/reference/scope/#scopeframework) for permanent NPCs.

   ```luau
   function CombatService.OnPlayerReady(player, data, bag)
   	local pet = spawnPet(player)

   	-- Destroys the agent automatically when the player leaves.
   	Twill.Navigation.new(pet, nil, bag)
   end
   ```

4. **Configure custom movement for non-humanoid models.**

   For vehicles or floating drones without a `Humanoid`, provide a `Move`
   function in `Options`. `Navigation` calls `Move` on every tick while the
   agent approaches a waypoint, and checks arrival from horizontal (X/Z)
   distance.

   ```luau
   local mover = Instance.new("AlignPosition")
   mover.Mode = Enum.PositionAlignmentMode.OneAttachment
   mover.Attachment0 = drone.PrimaryPart.Attachment
   mover.Parent = drone.PrimaryPart

   Twill.Navigation.new(drone, {
   	Agent = { AgentCanJump = false },
   	Move = function(position)
   		mover.Position = position
   	end,
   }, bag)
   ```

5. **Price materials and modifiers with `Agent.Costs`.**

   Pass `PathfindingService` agent parameters through `Agent`. Use `math.huge`
   for surfaces an NPC should avoid unless no other route exists.

   ```luau
   Twill.Navigation.new(npc, {
   	Agent = {
   		AgentRadius = 3,
   		AgentCanClimb = true,
   		Costs = {
   			Water = 20,
   			Lava = math.huge,
   			SafePath = 0.5,
   		},
   	},
   }, bag)
   ```

6. **Scale crowds and replicate only summary state.**

   Read `Navigation.GetStats()` to check `Waiting`, `Working`, and `Listed`.
   Raise the shared concurrency ceiling with `Navigation.SetBudget` only after
   widening `REPLAN_DISTANCE` and stopping agents that no player is near (goals
   past 3000 studs fail immediately with `"too far"`).

   ```luau
   local stats = Twill.Navigation.GetStats()
   if stats.Waiting > 10 then
   	Twill.Navigation.SetBudget(8)
   end

   if (npcAt - nearestPlayer).Magnitude > 250 then
   	agent:Stop()
   end
   ```

   Roblox replicates server-owned model transforms automatically, so publish
   only high-level status when the UI needs it:

   ```luau
   Twill.Replication.SetFor(player, "Pet", {
   	State = "following",
   	Distance = math.floor(distance),
   })
   ```

## Verify it works

1. Pass `Visualize = true` in `Navigation.new` options during a Studio playtest
   to draw waypoint balls inside `Workspace.TwillNavigation` (green steps,
   yellow jumps, red goal).
2. Watch the NPC walk to its target and confirm `Arrived` fires when it reaches
   the red marker.
3. Run `print(Twill.Navigation.GetStats())` in the server Command Bar and verify
   `Waiting` stays near `0` and `Listed` drops back to `0` once agents stop or
   arrive.
4. Set `Visualize = false` before publishing.
