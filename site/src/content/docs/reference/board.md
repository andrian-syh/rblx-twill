---
title: Board
description: An ordered data store leaderboard read from a cache and written in batches
---

```luau
local Board = require("@game/ServerScriptService/Twill/Board")

local wins = Board.new("Wins", { Size = 10 }, bag)
wins:Increment(player.UserId, 1)
wins.OnUpdated:Connect(showTop)
```

**Server only.** Requiring this from a client fails at the require.

## Reading

The top entries are read on a timer and cached, so `Top` never yields. A failed
read keeps the previous cached entries. New writes appear only after they flush
and the next read completes; ordered data stores can also take several seconds
to reflect updates.

## Writing

`Set` and `Increment` queue pending changes per entry instead of writing
immediately, flushing them together on a timer as one write per entry.

- An `Increment` after a `Set` adds to the pending `Set` value.
- A `Set` replaces any pending value for that key.
- Flushing stops when the ordered write budget runs out; remaining entries wait
  for the next flush.
- A failed write re-queues behind newer changes; a newer `Set` overrides it.

Pending changes flush on server shutdown and in the background when the board
is destroyed. In both cases, `Board` waits out any active flush and keeps
writing, including new changes added during shutdown, until empty or 25 seconds
pass. Remaining unwritten entries are lost and logged at `Error`.

Values must be whole numbers below 2^53 in magnitude, matching ordered data
store limits.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Board.new` | `[Server]` | `Board` | Open a leaderboard over an ordered data store |
| `Options` | `[Server]` | Type | Size, sort direction, refresh, and flush intervals |
| `Board:Set` | `[Server]` | `()` | Queue an absolute score for a key |
| `Board:Increment` | `[Server]` | `()` | Queue a score delta for a key |
| `Board:Top` | `[Server]` | `{ Entry }` | Read cached leaderboard entries |
| `Entry` | `[Server]` | Type | Snapshot row with key, user id, value, and rank |
| `Board:Flush` | `[Server]` | `()` | Write queued updates now |
| `Board:Refresh` | `[Server]` | `()` | Read the top entries now |
| `Board:Destroy` | `[Server]` | `()` | Stop timers and flush remaining changes |
| `Board.OnUpdated` | `[Server]` | `Signal` | Fires after each successful read |

### `Board.new`

`[Server]`

Opens a leaderboard over an ordered data store.

```luau
function Board.new(name: string, options: Options?, owner: Bag?): Board
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `name` | `string` | Ordered data store name, 1 to 50 characters. |
| `options` | `Options?` | Entry count, sort order, read interval, and write interval. |
| `owner` | `Bag?` | Bag that destroys the board when it closes. |

**Returns**

`Board` - The board, reading its first page in the background.

Throws on a name or option out of range.

### `Options`

| Field | Default | Meaning |
| :--- | ---: | :--- |
| `Size` | `10` | Entries shown, 1 to 100. |
| `Ascending` | `false` | Lowest first instead of highest first. |
| `Refresh` | `60` | Seconds between reads. At least 10. |
| `Flush` | `60` | Seconds between writes. At least 6. |

### `Board:Set`

`[Server]`

Queues an absolute value for an entry, replacing pending updates.

```luau
function Board:Set(key: number | string, value: number)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `key` | `number \| string` | A whole user id, or a string of 1 to 50 characters. |
| `value` | `number` | A whole number below 2^53 in magnitude. |

Throws on an invalid key or value.

### `Board:Increment`

`[Server]`

Queues a delta for an entry, or subtracts when negative.

```luau
function Board:Increment(key: number | string, delta: number)
```

Throws on an invalid key or delta.

### `Board:Top`

`[Server]`

Returns the last cached top entries without yielding.

```luau
function Board:Top(): { Entry }
```

**Returns**

`{ Entry }` - Frozen entries in board order.

### `Entry`

| Field | Type | Meaning |
| :--- | :--- | :--- |
| `Key` | `string` | The stored key. |
| `UserId` | `number?` | Numeric user id when `Key` parses as a number. |
| `Value` | `number` | The stored value. |
| `Rank` | `number` | Position on the board, starting at 1. |

### `Board:Flush`

`[Server]`

Writes pending changes now, waiting for any active flush to finish first.

```luau
function Board:Flush()
```

Yields.

### `Board:Refresh`

`[Server]`

Reads the top entries now, waiting for any active read to finish first.

```luau
function Board:Refresh()
```

Yields.

### `Board:Destroy`

`[Server]`

Stops scheduled reads and writes, and flushes pending changes in the
background. Safe to call more than once.

```luau
function Board:Destroy()
```

### `Board.OnUpdated`

`[Server]`

Fires with the frozen entries after each successful read.

```luau
Board.OnUpdated: Signal<(entries: { Entry }) -> ()>
```

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| Entries shown | 100 | Roblox |
| Store name and key length | 50 characters | Roblox |
| Largest value | below 2^53 | Roblox |
| Shortest time between reads | 10 seconds | Fixed |
| Shortest time between writes | 6 seconds | Fixed |
| Time to finish writing on shutdown | 25 seconds | Fixed |
