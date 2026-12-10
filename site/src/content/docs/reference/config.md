---
title: Config
description: Live experience configs read without yielding, with a declared default for every key
---

```luau
local Config = require("@game/ServerScriptService/Twill/Config")

Config.Configure({ Defaults = { BossHealth = 500, HalloweenLive = false } })
local health = Config.Get("BossHealth")
```

**Server only.** Requiring this from a client fails at the require.

Roblox does not expose experience configs to clients.

## Defaults that always answer

Every key is declared once with its fallback value. Reads never yield and
never fail: they return the delivered config value, or the default while none
has arrived.

A delivered value is kept only when its type matches its default. A string
delivered for a numeric key falls back to the default, and the mismatch logs at
`Warn`. Mismatched table values compare by identity, so they log again on each
refresh.

Reading an undeclared key throws, catching typos immediately. Returned table
values are deeply frozen; clone a table before modifying it.

## Loading and refreshing

Configs load in the background after `Configure` runs. If loading fails,
defaults stand in while retries back off from 5 seconds up to 60 seconds.

With `Refresh = "Auto"` (the default), published updates apply as soon as they
arrive. With `Refresh = "Manual"`, updates apply only when `Config.Refresh()`
is called.

## Per-player values

Roblox can target config values at specific players. `LoadFor` loads targeted
values for one player, and `GetFor` reads them, falling back to shared values
until loaded. Setting `PerPlayer = true` loads targeted values automatically as
players join.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Config.Configure` | `[Server]` | `()` | Declare defaults and start loading configs |
| `Config.Get` | `[Server]` | `any` | Read a shared key without yielding |
| `Config.GetFor` | `[Server]` | `any` | Read a player-targeted or shared key |
| `Config.LoadFor` | `[Server]` | `boolean` | Load targeted configs for one player |
| `Config.Observe` | `[Server]` | `Connection` | Run a callback now and on shared changes |
| `Config.Refresh` | `[Server]` | `()` | Apply queued updates in manual mode |
| `Config.IsLive` | `[Server]` | `boolean` | Report whether configs have loaded |
| `Config.Defaults` | `[Server]` | `{ [string]: any }` | Return the frozen table of defaults |

### `Config.Configure`

`[Server]`

Declares every key and its default, and starts loading. Call once during
`Init`.

```luau
function Config.Configure(options: Options)
```

**Options**

| Field | Type | Description |
| :--- | :--- | :--- |
| `Defaults` | `{ [string]: any }` | Every key and the value it falls back to. |
| `Refresh` | `("Auto" \| "Manual")?` | When new values are taken. `"Auto"` when omitted. |
| `PerPlayer` | `boolean?` | Whether to load targeted values as players join. |

Throws on a second call, on invalid `Refresh` or `PerPlayer` values, on a key
that is not a non-empty string, or on a `nil` default.

### `Config.Get`

`[Server]`

Reads a key's current value without yielding.

```luau
function Config.Get(key: string): any
```

**Returns**

`any` - The delivered value, or the default when none of the right type is
loaded.

Throws on a key `Configure` did not declare.

### `Config.GetFor`

`[Server]`

Reads a key's value for one player, including targeted overrides, without
yielding.

```luau
function Config.GetFor(player: Player, key: string): any
```

Throws on a key `Configure` did not declare.

### `Config.LoadFor`

`[Server]`

Loads targeted values for one player, or waits for a load already in flight.

```luau
function Config.LoadFor(player: Player): boolean
```

**Returns**

`boolean` - `true` when that player's targeted values are loaded. Yields.

### `Config.Observe`

`[Server]`

Calls back with a key's current value and again whenever the shared value
changes.

```luau
function Config.Observe(key: string, callback: (value: any) -> (), owner: Bag?): any
```

**Returns**

`any` - The connection, held by `owner` or the framework bag when omitted.

### `Config.Refresh`

`[Server]`

Applies the latest published values now.

```luau
function Config.Refresh()
```

Only needed when `Refresh = "Manual"`.

### `Config.IsLive`

`[Server]`

Reports whether configs have loaded at least once instead of falling back to
defaults.

```luau
function Config.IsLive(): boolean
```

### `Config.Defaults`

`[Server]`

Returns the frozen defaults table declared in `Configure`.

```luau
function Config.Defaults(): { [string]: any }
```

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| First wait before loading again | 5 seconds | Fixed |
| Longest wait before loading again | 60 seconds | Fixed |
| Active configs per experience, value sizes | See [Experience configs](https://create.roblox.com/docs/production/configs) | Roblox |
