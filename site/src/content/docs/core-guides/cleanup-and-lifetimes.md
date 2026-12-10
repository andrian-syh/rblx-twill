---
title: Clean up connections and instances
description: Pick the bag that matches how long something should live, and never write a teardown again
---

Use this guide to attach connections, instances, handles, and tasks to `Scope`
cleanup bags so Twill releases them automatically when a player leaves, a
character respawns, or a humanoid dies.

Prerequisites: complete
[Installing Twill](/getting-started/installation/)
and
[Write a service](/core-guides/services/).

## Use the bag you were handed

`OnPlayerReady` passes a player-scoped [`Bag`](/reference/bag/) as its third
argument. Most server code needs no other bag:

```luau
function CombatService.OnPlayerReady(player, data, bag)
	bag:Connect(player.CharacterAdded, onCharacter)
	bag:Add(buildHudFor(player))
end
```

That bag closes when the player leaves or when the server shuts down, so you do
not need to disconnect those listeners in `OnPlayerRemoving`.

## Pick the right lifetime

```luau
Twill.Scope.Player(player)
Twill.Scope.Character(character)
Twill.Scope.Alive(character)
```

| Bag | Closes when | Use it for |
| :--- | :--- | :--- |
| `Player` | The player leaves. | Session-wide listeners, state, and player UI. |
| `Character` | The character is removed at respawn. | Ragdolls, corpse effects, or healthbars that outlive death. |
| `Alive` | The humanoid dies or the character is removed. | Movement, abilities, input, and anything that stops on death. |

Putting a sprint loop or input binding inside `Character` leaves it running on
a dead body until respawn. Put death-bounded work in `Alive`.

## Bags are shared

Asking for the same scope returns the same `Bag` instance:

```luau
-- In two unrelated services
Twill.Scope.Player(player):Add(a)
Twill.Scope.Player(player):Add(b)
```

Neither service has to reference the other, and closing the scope cleans up
both entries newest first.

## Twill functions take a bag

Twill functions that start ongoing work accept an owner bag as their final
argument:

```luau
Twill.Loop.Every(1, tick, bag)
Twill.Loop.After(5, expire, bag)
Twill.Watch.Tagged("Door", onDoor, bag)
Twill.Tree.Build(spec, playerGui, bag)
Twill.Pool.new(template, { Size = 20 }, bag)
Twill.Navigation.new(npc, nil, bag)
```

Omitting that argument attaches the work to `Scope.Framework()`, which lives
until shutdown. That fits global server systems, not per-player or
per-character work.

## Anything with Destroy fits

```luau
bag:Add(instance)
bag:Add(subscription)
bag:Add(handle)
bag:Add(errors, "Destroy")
bag:Add(function()
	restoreSomething()
end)
```

A bag closes an `Instance`, `RBXScriptConnection`, `function`, or `thread`
automatically, and closes tables via `Destroy`, `Disconnect`, `destroy`, or
`disconnect`. For any other cleanup method name, pass the method string as the
second argument.

## What Destroy does not do

:::danger[Destroying a parent does not disconnect service listeners]
```luau
local sandbox = Instance.new("Folder")
local connection = Players.PlayerAdded:Connect(onJoin)

sandbox:Destroy()
-- onJoin still fires. Destroying an unrelated Instance never touches Players.
```

`Players` holds the connection, so destroying a folder or model leaves it alive.
Running unowned connections across test runs or respawns leaks listeners and
degrades frame times.
:::

Connect through a bag instead so cleanup happens automatically:

```luau
bag:Connect(Players.PlayerAdded, onJoin)
```

## Global connections

For connections that run for the full lifetime of the server or client:

```luau
Twill.Scope.Framework():Connect(
	MarketplaceService.PromptGamePassPurchaseFinished,
	onPassBought
)
```

## Using Scope on its own

`Scope` does not require `Lifecycle`. By default, `Scope` already connects to
`Players.PlayerRemoving` and closes `Scope.Player(player)` when a player
leaves.

`Lifecycle.Start` calls `Scope.OwnPlayerClosing()` on the server so
`OnPlayerRemoving` hooks can run before `Scope.Close(player)`.

:::caution[Call Scope.Close if you take over player closing]
Calling `Scope.OwnPlayerClosing()` disables `Scope`'s automatic closing on
`PlayerRemoving`. If your code does not call `Scope.Close(player)` afterwards,
every player bag leaks for the rest of the server lifetime.
:::

Use `OwnPlayerClosing` only when your own teardown must run before bags close:

```luau
Twill.Scope.OwnPlayerClosing()

Players.PlayerRemoving:Connect(function(player)
	unwindCustomState(player)
	Twill.Scope.Close(player)
end)
```

## Verify cleanup in Studio

1. Press **Play** in Roblox Studio and attach a temporary listener or print to a
   `Scope.Alive(character)` bag.
2. Reset the character (`Humanoid.Health = 0`) and confirm `Alive` cleanup runs
   before the new character spawns.
3. Check `bag:Count()` in the Command Bar before and after `Scope.Close(player)`
   or a custom `Bag.new():Destroy()` call to verify count drops to `0`.
