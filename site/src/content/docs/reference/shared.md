---
title: Shared
description: Cross-server messages and memory store maps, spent from one budget per server
---

```luau
local Shared = require("@game/ServerScriptService/Twill/Shared")

Shared.Publish("Announcements", { Text = "Double coins for an hour" })
Shared.Subscribe("Announcements", onAnnouncement, bag)
```

**Server only.** Requiring this from a client fails at the require.

## One budget per server

Every message this server publishes, every topic it listens to, and every
memory store request it makes is metered here. Twill's own traffic, such as
the release requests [`Store`](/reference/store/) sends, counts against the same
allowance as game code.

| Allowance | Per server |
| :--- | :--- |
| Messages published | 600 + 240 × players |
| Subscribe requests | 240 |
| Subscriptions held at once | 20 + 8 × players |
| Memory store request units | 100 + 120 × players |

Every row is a per-minute allowance except subscriptions held at once, which is
a concurrent count.

Messaging limits are per server. The memory store quota belongs to the whole
experience and no server sees what other servers spend, so `Shared` tracks a
per-server budget share based on player count.

A request that finds no room waits up to 5 seconds before failing. A failed
request retries up to 3 attempts total unless the error is permanent, such as an
oversized payload.

## Best-effort delivery

A published message may never arrive. Do not rely on `Publish` for critical
state updates. Player data changes belong in
[`Data.Edit`](/reference/data/#remote-edits-and-replication), which persists
whether or not any server is listening.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Shared.Publish` | `[Server]` | `boolean` | Publish a message to a topic |
| `Shared.Subscribe` | `[Server]` | `Connection?` | Listen to messages on a topic |
| `Shared.Map` | `[Server]` | `SharedMap` | Open a handle on a memory store hash map |
| `SharedMap:Get` | `[Server]` | `(boolean, any)` | Read one key from the hash map |
| `SharedMap:Set` | `[Server]` | `boolean` | Write a key with an expiry |
| `SharedMap:Update` | `[Server]` | `(boolean, any)` | Atomically transform a key in place |
| `SharedMap:Remove` | `[Server]` | `boolean` | Delete a key from the hash map |
| `Shared.Usage` | `[Server]` | `Usage` | Read current minute usage and limits |

### `Shared.Publish`

`[Server]`

Publishes a message to every server listening to a topic.

```luau
function Shared.Publish(topic: string, message: any): boolean
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `topic` | `string` | 1 to 80 characters. |
| `message` | `any` | Anything that encodes as JSON in 1024 bytes or fewer. |

**Returns**

`boolean` - `true` when the message was handed over. Delivery remains best
effort. Yields.

Throws on a topic out of range or a message that cannot be sent (too large, or
containing an unstorable value such as an `Instance`).

### `Shared.Subscribe`

`[Server]`

Listens to a topic until its owner bag closes.

```luau
function Shared.Subscribe(topic: string, callback: (data: any, sent: number) -> (), owner: Bag?): Connection?
```

**Returns**

`Connection?` - A handle with `Disconnect`, held by `owner` or the framework
bag when omitted. `nil` when listening could not start, such as when the
subscription limit is reached. Yields.

A callback that raises is logged at `Error` and skipped.

### `Shared.Map`

`[Server]`

Returns a handle on a memory store hash map.

```luau
function Shared.Map(name: string): SharedMap
```

Throws on a name that is empty, non-string, or longer than 128 characters.

Every method on `SharedMap` throws on a key that is empty, non-string, or
longer than 128 characters. `Set` and `Update` also throw on an expiry that is
not a whole number of seconds from 1 to 3888000.

### `SharedMap:Get`

`[Server]`

Reads one key from a hash map.

```luau
function SharedMap:Get(key: string): (boolean, any)
```

**Returns**

`boolean` - `true` when the read succeeded.

`any` - The stored value, `nil` when absent, or the error on failure. Yields.

### `SharedMap:Set`

`[Server]`

Writes one key in a hash map with an expiry.

```luau
function SharedMap:Set(key: string, value: any, expiry: number): boolean
```

**Returns**

`boolean` - `true` when the write succeeded. Yields.

`expiry` is a whole number of seconds from 1 to 3888000.

### `SharedMap:Update`

`[Server]`

Changes one key from its current value without overwriting concurrent edits.

```luau
function SharedMap:Update(key: string, transform: (current: any) -> any, expiry: number): (boolean, any)
```

**Returns**

`boolean` - `true` when the update succeeded.

`any` - The new value, or the error on failure. Yields.

Return `nil` from `transform` to leave the key unchanged. `transform` must not
yield and may run more than once on contention. Costs at least 2 request units.

### `SharedMap:Remove`

`[Server]`

Deletes one key from a hash map.

```luau
function SharedMap:Remove(key: string): boolean
```

**Returns**

`boolean` - `true` when the request succeeded. Yields.

### `Shared.Usage`

`[Server]`

Reports what this server has spent in the last minute against each ceiling.

```luau
function Shared.Usage(): Usage
```

**Returns**

`Usage` - `Publish`, `Subscribe`, `Listening`, and `Memory`, each paired with
its `Limit` field (such as `PublishLimit`).

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| Message size | 1024 bytes | Roblox |
| Topic length | 80 characters | Roblox |
| Map name and key length | 128 characters | Roblox |
| Longest expiry | 3888000 seconds | Roblox |
| Wait for room | 5 seconds | Fixed |
| Tries per request | 3 | Fixed |
