---
title: Teleport
description: Players sent between servers in groups, with carried data kept off the client
---

```luau
local Teleport = require("@game/ServerScriptService/Twill/Teleport")

local sent, code = Teleport.Send(ARENA_PLACE, squad, { Reserve = true, Data = { Mode = "ranked" } })
local data, reason = Teleport.Receive(player)
```

**Server only.** Requiring this from a client fails at the require.

## Data kept off the client

Standard Roblox teleport data travels through the client, so players can read
or tamper with it. `Teleport` stores carried data in a memory store through
[`Shared`](/reference/shared/) under each player's user id instead. The client
carries only a ticket signed by [`Token`](/reference/token/), and the arriving
server verifies the ticket and consumes the data once.

Every place that sends or receives data needs `Token` configured with the same
secret. Carried data expires after 600 seconds; a player arriving later
receives nothing.

## Groups and parties

`Send` splits players into batches of 50, the maximum per call. With
`Reserve = true`, it reserves one server first and sends every batch there so
groups larger than 50 stay together.

`Party = true` includes everyone on the current server who shares a `PartyId`
with any listed player.

## Retries

Failed `TeleportAsync` or `ReserveServerAsync` calls retry up to 5 attempts,
spaced 1 second apart, unless the error indicates invalid arguments.

A player turned down by `TeleportInitFailed` retries when waiting can resolve
the failure: 15 seconds after `Flooded` or 1 second after `Failure`, up to 5
attempts total. Other failures or exhausted retries fire `OnFailed`. Teleports
started outside this module are ignored.

Studio cannot teleport, so `Send` fails there.

## API

### `Teleport.Send`

`[Server]`

Sends players to a place with optional carried data.

```luau
function Teleport.Send(placeId: number, players: { Player }, options: Options?): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `placeId` | `number` | Destination place id. |
| `players` | `{ Player }` | Players to send. Players who already left are skipped. |
| `options` | `Options?` | Carried data, target server, and party inclusion. |

**Returns**

`boolean` - `true` when every call was accepted. `OnFailed` reports players
rejected afterwards.

`string?` - The reserved server access code when `Reserve = true`, or a
failure reason when `false`.

Yields. Throws on a non-positive or fractional `placeId`, a list containing
non-players, conflicting destination options, or `Data` passed before
`Token` is configured.

### `Options`

| Field | Type | Meaning |
| :--- | :--- | :--- |
| `Data` | `any?` | Carried payload. Must fit in a memory store. |
| `Reserve` | `boolean?` | Reserve one server and send everyone there. |
| `AccessCode` | `string?` | Send to a previously reserved server. |
| `ServerId` | `string?` | Send to a specific running server instance. |
| `Party` | `boolean?` | Include server-mates sharing a party with any listed player. |

Specify at most one of `Reserve`, `AccessCode`, and `ServerId`.

### `Teleport.Receive`

`[Server]`

Reads and removes the data a player carried to this server. Call after arrival.

```luau
function Teleport.Receive(player: Player): (any, Reason?)
```

**Returns**

`any` - The carried data, or `nil`.

`Reason?` - Refusal reason: `"none"`, `"malformed"`, `"forged"`, `"expired"`,
`"wrong audience"`, `"missing"`, `"unreachable"`, or `"taken"`. Yields.

A second call for the same player returns `"taken"`. After `"unreachable"`,
calling again retries the memory store read.

### `Teleport.OnFailed`

`[Server]`

Fires for each player who could not be sent.

```luau
Teleport.OnFailed: Signal<(player: Player, result: Enum.TeleportResult, message: string) -> ()>
```

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| Players per call | 50 | Roblox |
| Time carried data is kept | 600 seconds | Fixed |
| Tries per call or player | 5 | Fixed |
| Wait after `Flooded` | 15 seconds | Fixed |
| Wait after `Failure` | 1 second | Fixed |
