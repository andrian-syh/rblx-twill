---
title: Data
description: Player data with versioning, branches, and writes that reach any user
---

```luau
local Twill = require("@game/ServerScriptService/Twill")
Twill.Data.Configure({ Store = "PlayerData", Version = 1, Template = { Coins = 0 } })
Twill.Lifecycle.SetPlayerGate(Twill.Data.Gate)
```

**Server only.** Requiring this from a client fails at the require.

`Data` layers templates, migrations, transactions, and a joining gate on top
of [`Store`](/reference/store/). See
[Data and session lifecycle](/explanation/data-and-sessions/) for the session
envelope and recovery model.

## Configuration, gate, and leaving

Call `Data.Configure` once during `Init`; a second call throws. Wire
`Data.Gate` into [`Lifecycle`](/reference/lifecycle/) so services only see a
player after their data loads.

A failed load kicks the player instead of overwriting stored data with the
template:

```text
Your saved data could not be loaded.

You have not lost anything. Please rejoin.
```

A session claimed by another server kicks with a different message. In Studio
without storage access, `Data` switches to stand-in memory stores and logs one
warning.

A player's sessions end when their [`Scope.Player`](/reference/scope/) bag
closes. Under `Lifecycle`, that runs after the last `OnPlayerRemoving`, so
changes made there are included in the final save.

## Versions, migrations, and branches

`Version` is the schema version this server expects, and `Migrations` maps
target versions (`2` through `Version`) to upgrade functions. Steps run in
ascending order on a copy; a missing step is skipped, and a step that raises
kicks the player while leaving stored data untouched.

New players start from `Template` at `Version` without running migrations. Data
saved at a version higher than `Version` is left untouched and logged once so
server rollbacks do not re-run migrations. Missing template fields are filled
in after migration without overwriting existing values.

Branches are separate stores under the same user (`<Store>_<branch>`), each
with its own template, version, migrations, and `Validate`. Use branches for
large or rarely read data. They load on demand via `LoadBranch` (concurrent
callers share one load), close on `UnloadBranch` or player exit, and cannot be
named `main`.

## Validation and transactions

`Validate` checks data before every save. It runs inside the storage write,
must not yield, and may run more than once per save. Returning anything other
than `true` (or raising or yielding) skips the save, logs the second return
value as the reason, and leaves the previous good save intact. On exit, an
invalid session still releases its lock so the next server does not wait.

`Data.Transact` runs a synchronous mutation against live player data and reverts
it in place if the callback raises, yields, or produces data that fails
`Validate`. Nested transactions join the outer one. Use `Data.Defer` inside a
transaction to run side effects (signals, analytics) only if the outer
transaction commits.

```luau
local bought, reason = Data.Transact(player, function(data)
	assert(data.Coins >= 250, "not enough coins")
	data.Coins -= 250
	data.Owned.Sword = true
end)
```

## Remote edits and replication

`Data.Edit` and `Data.Reset` target any user ID across servers. If this server
holds the session, the change runs locally against `Validate` and saves;
otherwise it is queued into the key via `Store:MessageAsync` and applied when
a server next loads or saves the key.

| Outcome | Meaning |
| :--- | :--- |
| `applied` | Written here and saved. |
| `queued` | Left on the key. It lands when a server holds them. |
| `blocked` | Something along that path is not a table. |
| `refused` | The scope's `Validate` check rejected the result. Nothing changed. |
| `unknown` | No scope by that name. |
| `unsupported` | The value would not survive being saved. |
| `failed` | The change could not be sent. |

`Replicate` names top-level fields published only to that player under the
[`Replication`](/reference/replication/) key `Data`. Unlisted fields never
leave the server. Views rebuild and diff every 0.1 seconds, so keep large
tables out of `Replicate`.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| [`Data.Configure`](#dataconfigure) | `[Server]` | `()` | Configures the main store, template, and branches. |
| [`Data.IsConfigured`](#dataisconfigured) | `[Server]` | `boolean` | Reports whether `Configure` has run. |
| [`Data.Check`](#datacheck) | `[Server]` | `(boolean, string?)` | Runs `Validate` without saving. |
| [`Data.Gate`](#datagate) | `[Server]` | `()` | Player gate holding join until data opens. |
| [`Data.Get`](#dataget) | `[Server]` | `T?` | Returns a player's live data table. |
| [`Data.IsReady`](#dataisready) | `[Server]` | `boolean` | Reports whether a player's session is active. |
| [`Data.GetOffline`](#datagetoffline) | `[Server]` | `{ [string]: any }?` | Reads live data or a migrated offline copy. |
| [`Data.Save`](#datasave) | `[Server]` | `()` | Queues an early save for one player. |
| [`Data.SaveNow`](#datasavenow) | `[Server]` | `boolean` | Saves and waits for confirmation. |
| [`Data.Transact`](#datatransact) | `[Server]` | `(boolean, string?)` | Runs an atomic, rollback-safe mutation. |
| [`Data.Defer`](#datadefer) | `[Server]` | `()` | Defers an effect until the transaction commits. |
| [`Data.SaveAll`](#datasaveall) | `[Server]` | `()` | Queues an early save for all open sessions. |
| [`Data.LoadBranch`](#dataloadbranch) | `[Server]` | `T?` | Opens and returns a branch's live table. |
| [`Data.GetBranch`](#datagetbranch) | `[Server]` | `T?` | Returns an already open branch table. |
| [`Data.IsBranchLoaded`](#dataisbranchloaded) | `[Server]` | `boolean` | Reports whether a branch session is active. |
| [`Data.UnloadBranch`](#dataunloadbranch) | `[Server]` | `()` | Closes an open branch early. |
| [`Data.ListBranches`](#datalistbranches) | `[Server]` | `{ string }` | Lists configured branch names in sorted order. |
| [`Data.Edit`](#dataedit) | `[Server]` | `Outcome` | Edits a field for any online or offline user. |
| [`Data.Reset`](#datareset) | `[Server]` | `Outcome` | Resets a field or whole scope to template. |
| [`Data.Inspect`](#datainspect) | `[Server]` | `{ [string]: any }?` | Reads session holder and metadata for a scope. |
| [`Data.Versions`](#dataversions) | `[Server]` | `any` | Returns a version history walk for a scope. |
| [`Data.Migrate`](#datamigrate) | `[Server]` | `()` | Applies migration steps to stored data in place. |

### `Data.Configure`

`[Server]`

Prepares the store, the template, and the upgrade path.

```luau
function Data.Configure(config: Config)
```

**Config**

| Field | Type | Description |
| :--- | :--- | :--- |
| `Store` | `string` | The DataStore name. |
| `Template` | `{ [string]: any }` | What a player starts with. |
| `Version` | `number?` | The shape this server expects. `1` when left out. |
| `Migrations` | `{ [number]: (data) -> () }?` | Keyed by the version each step produces. |
| `Branches` | `{ [string]: Branch }?` | Separate stores under the same user. |
| `Replicate` | `{ string }?` | Field names the player's own client should see. |
| `Validate` | `((data) -> (boolean, string?))?` | A check every save must pass. |

A `Branch` takes `Template`, `Version`, `Migrations` and `Validate` with the
same meanings.

Throws on a second call, missing or empty `Store`, non-table `Template`, a
branch named `main`, non-integer `Version`, or migration keys outside `2` to
`Version`.

### `Data.IsConfigured`

`[Server]`

Reports whether a store has been configured.

```luau
function Data.IsConfigured(): boolean
```

### `Data.Check`

`[Server]`

Runs a store's `Validate` check on data without saving it.

```luau
function Data.Check(data: { [string]: any }, branch: string?): (boolean, string?)
```

**Returns**

`boolean` - `true` when the store accepts the data, or when no check exists.

`string?` - The reason when refused.

Throws before `Configure`, on non-table data, and on an unknown branch.

### `Data.Gate`

`[Server]`

Holds a joining player until their data exists, then releases them with it.

```luau
function Data.Gate<T>(player: Player, ready: (data: T) -> ())
```

Kicks the player when the session could not be opened. Yields. Throws when used
before `Configure`.

### `Data.Get`

`[Server]`

Returns a player's live data.

```luau
function Data.Get<T>(player: Player): T?
```

Write to it directly; there is no `Set` or commit step. Returns `nil` when no
session is open. Throws when given anything but a `Player`.

### `Data.IsReady`

`[Server]`

Reports whether a player's data is loaded and their session still holds.

```luau
function Data.IsReady(player: Player): boolean
```

### `Data.GetOffline`

`[Server]`

Reads any user's data, whether or not they are on this server.

```luau
function Data.GetOffline(userId: number, branch: string?): { [string]: any }?
```

Returns the live table for a player held here, or a migrated, template-filled
copy for anyone else. Yields. Throws before `Configure`, on non-numeric user
IDs, or on an unknown branch.

### `Data.Save`

`[Server]`

Requests an early save for one player.

```luau
function Data.Save(player: Player)
```

Returns before the write lands.

### `Data.SaveNow`

`[Server]`

Saves a player and waits until the write is confirmed.

```luau
function Data.SaveNow(player: Player, verify: ((saved: { [string]: any }) -> boolean)?, timeout: number?): boolean
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose data to write. |
| `verify` | `((saved) -> boolean)?` | Given the data that landed. Return `true` when it holds the change. |
| `timeout` | `number?` | Seconds to wait. `30` when left out. |

**Returns**

`boolean` - `true` when the write landed and `verify` accepted it. Yields for
at most `timeout` seconds.

Only a save that read the data after the call counts. A save refused by
`Validate` returns `false`.

### `Data.Transact`

`[Server]`

Makes several changes to a player's data as one: all stay, or none does.

```luau
function Data.Transact<T>(player: Player, change: (data: T) -> ()): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose data to change. |
| `change` | `(data: T) -> ()` | Makes the changes on the live data. Raise to undo them all. |

**Returns**

`boolean` - `true` when every change was kept. `string?` - why nothing was
kept: the raised error, `a transaction cannot yield`, the `Validate` refusal, or
`data is not loaded`.

Throws when `player` is not a `Player` or `change` is not a function.

### `Data.Defer`

`[Server]`

Runs an effect once the player's open transaction is kept.

```luau
function Data.Defer(player: Player, effect: () -> ())
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose transaction decides. |
| `effect` | `() -> ()` | What to do once the change is certain to stay. |

With no transaction open, the effect runs at once. An effect queued by a
rolled-back transaction never runs.

### `Data.SaveAll`

`[Server]`

Requests an early save for every open session, branches included.

```luau
function Data.SaveAll()
```

Returns before writes land. Open sessions flush on shutdown automatically;
`Configure` also connects `ServerRestartScheduled` when available.

### `Data.LoadBranch`

`[Server]`

Opens a branch for a player, or hands back the one already open.

```luau
function Data.LoadBranch<T>(player: Player, name: string): T?
```

Concurrent callers wait on the same load. Yields. Throws when given anything
but a `Player` or an unknown branch name.

### `Data.GetBranch`

`[Server]`

Returns an already open branch without loading anything.

```luau
function Data.GetBranch<T>(player: Player, name: string): T?
```

### `Data.IsBranchLoaded`

`[Server]`

Reports whether a branch is open and its session still holds.

```luau
function Data.IsBranchLoaded(player: Player, name: string): boolean
```

### `Data.UnloadBranch`

`[Server]`

Closes a branch early.

```luau
function Data.UnloadBranch(player: Player, name: string)
```

### `Data.ListBranches`

`[Server]`

Lists the branch names this store was configured with.

```luau
function Data.ListBranches(): { string }
```

Returns a fresh sorted list.

### `Data.Edit`

`[Server]`

Writes one field of a user's data, wherever that user is.

```luau
function Data.Edit(userId: number, scope: string, path: string, value: any): Outcome
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `userId` | `number` | Whose data to edit. |
| `scope` | `string` | `"main"`, or a branch name. |
| `path` | `string` | Dot separated, such as `Stats.Coins`. |
| `value` | `any` | What to write. `nil` removes the field. |

Unstorable values return `unsupported` with a warning to encode with
[`Serialize.Encode`](/reference/serialize/) first. Edits rejected by
`Validate` return `refused` and change nothing.

Yields. Throws before `Configure`, on non-numeric user IDs, or on an empty
path.

### `Data.Reset`

`[Server]`

Puts a field, or a whole scope, back to its template.

```luau
function Data.Reset(userId: number, scope: string, path: string?): Outcome
```

Leave `path` out to restore the whole scope. Whole-scope resets rewrite the live
table in place and preserve fields starting with `__twill`. Throws before
`Configure` or on non-numeric user IDs.

### `Data.Inspect`

`[Server]`

Reports who holds a user's scope and what the key records about it.

```luau
function Data.Inspect(userId: number, scope: string): { [string]: any }?
```

**Returns**

`{ [string]: any }?` - `Holder`, `Created`, `Updated`, `Loads` and `Users`, or
`nil` when empty or unknown. Yields. `Updated` is `0` on an unwritten key.

### `Data.Versions`

`[Server]`

Walks back through what a user's scope held before.

```luau
function Data.Versions(userId: number, scope: string): any
```

**Returns**

`any` - A walk (`NextAsync` returns versions newest first, then `nil`), or
`nil` for an unknown scope.

```luau
local walk = Data.Versions(userId, "main")
while true do
	local older = walk:NextAsync()
	if not older then break end
	print(older.Updated, older.Data.Coins)
end
```

### `Data.Migrate`

`[Server]`

Raises stored data to a version by applying each upgrade in turn.

```luau
function Data.Migrate(stored: { [string]: any }, version: number, steps: { [number]: (data) -> () })
```

Mutates `stored` in place. Data already at or past `version` is left untouched.
Throws when `__twillVersion` is not a number or when a step raises.

### Outcome type

```luau
export type Outcome = "applied" | "queued" | "blocked" | "refused" | "unknown" | "unsupported" | "failed"
```

## Limits

| Limit | Value |
| :--- | ---: |
| Time between replication refreshes | 0.1 seconds |
| `SaveNow` default timeout | 30 seconds |
| Key size | 4,194,304 characters |
| Autosave, set by `Store` | 180 seconds |
