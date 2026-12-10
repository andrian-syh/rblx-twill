---
title: Random
description: Draws a player cannot predict, and rolls they can check
---

```luau
local Random = require("@game/ServerScriptService/Twill/Random")

local prize = Random.Pick(lootTable)
local code = Random.Id(16)
```

**Server only.** Requiring this from a client fails at the require.

Every draw comes from a cryptographic generator rather than `math.random`, so
earlier results reveal nothing about the next.

## Rounds

A round makes an outcome auditable. Publish its commitment before anything is
drawn, then reveal the seed afterwards so anyone can verify the sequence came
from a seed fixed in advance.

```luau
local round = Random.Commit()
announce(round.Commitment)

local prize = round:Pick(lootTable)

announce(round:Reveal())
```

Call `Random.Verify(commitment, seed)` to check the seed against the
commitment, and `Random.Replay(seed)` to reproduce the draws.

A round holds 32 seed bytes. Its commitment is the SHA-256 hash of those bytes,
and its reveal is those bytes as hexadecimal. Draws read from keyed Blake3
over the seed in 64-byte blocks, so any Blake3 implementation reproduces them.

The stream is ordered. Replaying calls in a different order produces different
results. For the full flow, see
[Run a draw a player can audit](/guides/provably-fair-draws/).

## Even draws only

`Pick` and `Shuffle` treat every entry as equally likely. For weighted draws,
use [`Chance`](/reference/chance/), which accepts a round from this module so
weighted outcomes stay auditable.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Random.Bytes` | `[Server]` | `buffer` | Generate cryptographic random bytes |
| `Random.Int` | `[Server]` | `number` | Draw an unbiased integer in `[min, max]` |
| `Random.Number` | `[Server]` | `number` | Draw a floating-point number in `[min, max)` |
| `Random.Pick` | `[Server]` | `T` | Pick one uniform item from an array |
| `Random.Shuffle` | `[Server]` | `{ T }` | Shuffle an array in place uniformly |
| `Random.Id` | `[Server]` | `string` | Generate an alphanumeric random identifier |
| `Random.Commit` | `[Server]` | `Round` | Start an auditable committed round |
| `Random.Replay` | `[Server]` | `Round` | Reopen a revealed round from its seed |
| `Random.Verify` | `[Server]` | `boolean` | Verify a revealed seed against a commitment |
| `Round:Int` | `[Server]` | `number` | Draw an unbiased integer from the round |
| `Round:NextNumber` | `[Server]` | `number` | Draw a 53-bit fraction from the round |
| `Round:Pick` | `[Server]` | `T` | Pick one uniform item from the round |
| `Round:Reveal` | `[Server]` | `string` | Return the round's hexadecimal seed |

### `Random.Bytes`

`[Server]`

Returns the requested number of unpredictable bytes.

```luau
function Random.Bytes(count: number): buffer
```

**Returns**

`buffer` - That many unpredictable bytes.

Throws when `count` is not a whole number of zero or more.

### `Random.Int`

`[Server]`

Returns a whole number between `min` and `max`, inclusive.

```luau
function Random.Int(min: number, max: number): number
```

**Returns**

`number` - A uniform integer in `[min, max]`.

Throws on fractional bounds, `max < min`, or a span wider than 32 bits.
`min == max` returns that value. Values outside an even multiple of the span
are rejected and redrawn so low outcomes are never favoured over high ones.

### `Random.Number`

`[Server]`

Returns a number between the bounds.

```luau
function Random.Number(min: number?, max: number?): number
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `min` | `number?` | Lower bound. Zero when omitted. |
| `max` | `number?` | Upper bound. One when omitted. |

**Returns**

`number` - A value in `[min, max)`.

Throws when either provided bound is not finite.

### `Random.Pick`

`[Server]`

Returns one entry from a list, each equally likely.

```luau
function Random.Pick<T>(list: { T }): T
```

**Returns**

`T` - One entry from `list`.

Throws when the list is empty.

### `Random.Shuffle`

`[Server]`

Reorders a list in place, every permutation equally likely.

```luau
function Random.Shuffle<T>(list: { T }): { T }
```

**Returns**

`{ T }` - The same list, reordered.

Throws when given anything other than a table. Because it mutates in place,
clone shared tables before shuffling:

```luau
local order = Random.Shuffle(table.clone(LOOT))
```

### `Random.Id`

`[Server]`

Returns random alphanumeric text of the given length.

```luau
function Random.Id(length: number): string
```

**Returns**

`string` - Text of that length drawn from 62 letters and digits.

Throws when `length` is not a whole number above zero. Use it for redeem codes,
session ids, and the [`Token`](/reference/token/) secret:

```luau
Twill.Token.Configure({ Secret = Random.Id(64) })
```

### `Random.Commit`

`[Server]`

Opens a round whose commitment can be published before anything is drawn.

```luau
function Random.Commit(): Round

export type Round = {
	Commitment: string,
	Int: (self: Round, min: number, max: number) -> number,
	NextNumber: (self: Round) -> number,
	Pick: <T>(self: Round, list: { T }) -> T,
	Reveal: (self: Round) -> string,
}
```

**Returns**

`Round` - A round with its `Commitment` ready to publish.

Publish `Commitment` first, draw, then reveal.

### `Random.Replay`

`[Server]`

Reopens a revealed round so its draws can be reproduced in order.

```luau
function Random.Replay(seed: string): Round
```

**Returns**

`Round` - A round reproducing the original stream.

Throws when the seed is not 32 bytes of hexadecimal text.

### `Random.Verify`

`[Server]`

Reports whether a revealed seed matches a published commitment.

```luau
function Random.Verify(commitment: string, seed: string): boolean
```

**Returns**

`boolean` - `true` only when the seed hashes to `commitment`.

Malformed inputs return `false` instead of throwing, so untrusted input can be
passed directly. The [`verifyroll` command](/reference/admin/#verifyroll)
exposes this check in the console.

### `Round:Int`

`[Server]`

Returns a whole number in `[min, max]` from this round's stream.

```luau
function round:Int(min: number, max: number): number
```

**Returns**

`number` - A uniform integer in `[min, max]`.

Throws on the same bounds `Random.Int` refuses.

### `Round:NextNumber`

`[Server]`

Returns a fraction in `[0, 1)` from this round's stream.

```luau
function round:NextNumber(): number
```

**Returns**

`number` - A 53-bit fraction from zero up to one.

Named to match `Random:NextNumber()` so [`Chance`](/reference/chance/) can
draw from a round directly. Consumes two 32-bit stream words per call, twice
the stream usage of `Round:Int`.

### `Round:Pick`

`[Server]`

Returns one entry from a list using this round's stream.

```luau
function round:Pick<T>(list: { T }): T
```

**Returns**

`T` - One entry from `list`, each equally likely.

Throws when the list is empty.

### `Round:Reveal`

`[Server]`

Returns the seed so anyone can verify the commitment and replay the draws.

```luau
function round:Reveal(): string
```

**Returns**

`string` - The 32-byte seed encoded as hexadecimal.

Reveal only after the round ends; the seed fixes the entire stream.

## Limits

| Limit | Value |
| :--- | ---: |
| Seed | 32 bytes |
| Revealed seed as text | 64 hexadecimal characters |
| Widest span `Int` draws | 2^32 values |
| Stream block | 64 bytes |
| `Id` alphabet | 62 characters |
| `NextNumber` precision | 53 bits |
