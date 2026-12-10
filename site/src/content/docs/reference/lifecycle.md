---
title: Lifecycle
description: Service discovery, boot order, and the pipeline a joining player passes through
---

```luau
local Twill = require("@game/ServerScriptService/Twill")
local Services = game:GetService("ServerScriptService").Services

Twill.Lifecycle.SetPlayerGate(Twill.Data.Gate)
Twill.Lifecycle.Start(Services)
```

Hooks are called dot style and never receive `self`. See
[Framework architecture](/explanation/architecture/) for how both sides discover
and boot services.

## Discovery

Every direct `ModuleScript` child of a folder passed to `Start` becomes a
service. A module is discovered by being there, so adding one is adding a file.

Three cases are reported and skipped rather than raised:

| Case | What happens |
| :--- | :--- |
| A nested folder | Warned, with a note to pass it to `Start` as well. |
| A duplicate service name | Warned, and the second one is skipped. |
| A module that fails to load | Reported with its error. |

A module returning anything but a table is ignored without a word.

## Boot order and critical services

Services boot by `Priority` ascending, ties broken by name. A service without
a `Priority` gets `100`, so lower numbers run first and higher numbers run last.

Every `Init` finishes before any `Start` begins. `Init` runs in order on the
calling thread; `Start` runs on its own thread per service, so one that yields
does not hold up the rest. Read another service in `Start` and after, not in
`Init`, because during `Init` the other service has not set itself up.

A service marked `Critical` that raises in `Init` or `Start` locks the side. On
the server, every present and future player is kicked with
`Critical service '<Name>' failed <Hook>.`. Only the first failure counts, and
it is reported once. A service without `Critical` that raises is reported and
stepped over, and boot continues.

## The player pipeline and gate

The pipeline is server only. On a client, `PlayerAdded` means somebody else
joined, so there is nothing to hold.

```luau
Lifecycle.SetPlayerGate(Data.Gate)
```

Install the gate during `Init`. A gate receives the player and a release
callback; calling release twice does nothing. Nothing sees the player until
release is called. Set after `Start`, `SetPlayerGate` warns and players who
already joined were never held.

When the gate releases a player, every service receives `OnPlayerReady(player,
data, bag)` in boot order on one thread. A hook that yields delays later
services for that player, so start slow work with `task.spawn` or put it in
`bag`. A gate that raises kicks the player with
`This server failed to load your session. Please rejoin.`.

Leaving runs `OnPlayerRemoving` in reverse boot order, so a service reads its
dependencies before they unwind. A player still held by the gate skips
`OnPlayerRemoving`, though their bag still closes. `Start` calls
[`Scope.OwnPlayerClosing`](/reference/scope/), so player bags close after the
last `OnPlayerRemoving`.

## API

### `Lifecycle.Start`

`[Server]` | `[Client]`

Discovers services in the given folders and runs the boot sequence.

```luau
function Lifecycle.Start(folders: Instance | { Instance })
```

Takes one folder or a list. Calling it a second time warns and does nothing.

Throws when given anything but instances.

### `Lifecycle.SetPlayerGate`

`[Server]`

Installs the gate that holds joining players until whatever they need exists.

```luau
function Lifecycle.SetPlayerGate(gate: PlayerGate?)
```

```luau
type PlayerGate = (player: Player, release: (data: any) -> ()) -> ()
```

Pass `nil` to remove the gate. Throws on a client.

### `Lifecycle.Get`

`[Server]` | `[Client]`

Returns a booted service by name.

```luau
function Lifecycle.Get<T>(name: string): T
```

The service table itself, not a copy. Safe from `Start` onwards, not before.

Throws when no service was discovered under that name.

### `Lifecycle.GetBootOrder`

`[Server]` | `[Client]`

Returns every registered service name, in the order they boot.

```luau
function Lifecycle.GetBootOrder(): { string }
```

A fresh list, safe to keep or reorder. The console reads this through
[`twill boot`](/reference/admin/).

### `Lifecycle.GetFailure`

`[Server]` | `[Client]`

Returns why this side refused to boot.

```luau
function Lifecycle.GetFailure(): string?
```

`nil` while the side is healthy.

### Service fields

Every field is optional. A module with none of them still counts as a service.

```luau
local MyService = {}
MyService.Priority = 50
function MyService.Init() end
function MyService.Start() end
return MyService
```

| Field | Type | Meaning |
| :--- | :--- | :--- |
| `Priority` | `number?` | Boot position, ascending. `100` when left out. |
| `Critical` | `boolean?` | Whether failing `Init` or `Start` locks the side. |
| `Init` | `(() -> ())?` | Set up. Every `Init` finishes before any `Start`. |
| `Start` | `(() -> ())?` | Run. Each on its own thread. |
| `OnPlayerReady` | `((player, data, bag) -> ())?` | Server only. Called in boot order once the gate releases. |
| `OnPlayerRemoving` | `((player) -> ())?` | Server only. Called in reverse boot order. |

## Limits

| Limit | Value |
| :--- | ---: |
| Default service `Priority` | 100 |
