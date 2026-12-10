---
title: Store
description: A DataStore key held by one server at a time, saved while it is held
---

```luau
local Store = require("@game/ServerScriptService/Twill/Store")
local guilds = Store.New("Guilds", { Members = {}, Level = 1 })
local keep = guilds:StartSessionAsync("guild-4812")
keep.Data.Level += 1
```

**Server only.** Requiring this from a client fails at the require.

`Twill.Store` is the locking store underneath [`Data`](/reference/data/). Reach
for it directly for non-player keys such as guilds, shared worlds, or
snapshots. See [Data and session lifecycle](/explanation/data-and-sessions/)
for envelope structure and recovery details.

## Session ownership and handoff

Every key stores its active holder mark and a monotonically increasing `Loads`
count. Writes succeed only when both still match the handle. If another server
takes the key after a stall, the stale server's write is rejected,
`OnSessionEnd` fires, and later `Save` calls return `false`.

`StartSessionAsync` waits rather than failing when another server holds a key:

| Stage | What happens |
| :--- | :--- |
| First attempt | Registers a claim on the key and asks the holder to release it. |
| While waiting | Re-reads after `FirstRepeat`, then every `LoadRepeat` seconds. |
| After `StealAfter` | Takes the key if the initial claim still stands. |
| Any time | Takes the key immediately if the holder has not written for `AssumeDead`. |
| After `StartTimeout` | Gives up and returns `nil`. |

`Steal = true` skips waiting and takes the key immediately, risking the prior
holder's unsaved changes. If the same server re-takes a key whose previous
handle here still held unsaved changes, the new handle inherits a copy of them
and closes the old handle.

## Storage failures and closing

Failed storage calls retry up to `Attempts` times with randomised exponential
backoff.

| What fails | What the store does |
| :--- | :--- |
| Ordinary save | Returns `false`. Data stays held for the next save. |
| Final write of `EndSession` | Returns `false`, keeps the key, and retries every `LoadRepeat` seconds until it lands or is taken. |
| Final write on `BindToClose` or `CloseAsync` | Keeps retrying failed final writes until each key releases or 25 seconds run out (or `patience` in `CloseAsync`), and logs how many were still held. |
| Write with unknown outcome | Retries safely; `MessageAsync` nonces prevent duplicate application. |
| Caller thread cancelled | The in-flight write finishes and releases its key lock. |

Unstorable values (non-finite numbers, invalid UTF-8, `Instance`, cyclic tables)
are rejected before reaching DataStore, logging the offending field. Each
handle's `Size` records its last encoded byte length and warns once past
`3,000,000` of `4,194,304` characters.

## Mail

`MessageAsync` writes a change directly into the key's queue whether or not a
server holds it, and nudges any active holder. The holder receives queued items
via `MessageHandler` on attachment and after every save; call `done()` to
acknowledge an item so it is removed on the next save.

## Unreadable keys

If `StartSessionAsync` reads a value this store did not write, a newer envelope
format, or data that fails to unpack, it leaves the key untouched, fires
`Store.OnOverwrite`, and returns `nil` without retrying.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| [`Store.New`](#storenew) | `[Server]` | `Store` | Opens a store with template and config. |
| [`Store:Check`](#storecheck) | `[Server]` | `(boolean, string?)` | Runs `Validate` without writing. |
| [`Store:StartSessionAsync`](#storestartsessionasync) | `[Server]` | `Keep?` | Acquires a locked session handle for a key. |
| [`Store:GetAsync`](#storegetasync) | `[Server]` | `Keep?` | Reads a key into a read-only handle. |
| [`Store:VersionQuery`](#storeversionquery) | `[Server]` | `Query` | Returns a version history walk for a key. |
| [`Store:MessageAsync`](#storemessageasync) | `[Server]` | `boolean` | Appends mail to a key for its holder. |
| [`Store:RemoveAsync`](#storeremoveasync) | `[Server]` | `boolean` | Ends local handles and deletes a key. |
| [`Store:CloseAsync`](#storecloseasync) | `[Server]` | `number` | Closes all sessions on this store and waits. |
| [`Store.Reach`](#storereach) | `[Server]` | `Reach` | Reports current storage reachability. |
| [`Store.AwaitReach`](#storeawaitreach) | `[Server]` | `Reach` | Yields until storage reachability settles. |
| [`Store.IsStrained`](#storeisstrained) | `[Server]` | `boolean` | Reports whether repeated failures tripped strain. |
| [`Store.IsClosing`](#storeisclosing) | `[Server]` | `boolean` | Reports whether server shutdown has started. |
| [`Keep:IsActive`](#keepisactive) | `[Server]` | `boolean` | Reports whether this handle can still write. |
| [`Keep:Save`](#keepsave) | `[Server]` | `boolean` | Saves immediately and waits for result. |
| [`Keep:EndSession`](#keependsession) | `[Server]` | `boolean` | Saves once more and releases the key. |
| [`Keep:SetAsync`](#keepsetasync) | `[Server]` | `boolean` | Writes back a read-only handle. |
| [`Keep:Reconcile`](#keepreconcile) | `[Server]` | `()` | Fills missing template fields in `Data`. |
| [`Keep:AddUserId`](#keepadduserid) | `[Server]` | `()` | Associates a user ID for GDPR removal. |
| [`Keep:RemoveUserId`](#keepremoveuserid) | `[Server]` | `()` | Removes an associated user ID. |
| [`Keep:MessageHandler`](#keepmessagehandler) | `[Server]` | `()` | Registers a handler for incoming key mail. |

### `Store.New`

`[Server]`

Opens a store, with what a key holds before anything is written to it.

```luau
function Store.New(name: string, template: { [string]: any }?, config: Config?): Store
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `name` | `string` | The DataStore name. |
| `template` | `{ [string]: any }?` | Initial data for unwritten keys. Copied on use. |
| `config` | `Config?` | Optional behaviour and retry overrides. |

**Returns**

`Store` - The store. `Store.Mock` is an in-memory stand-in that resets on
shutdown and also rejects yielding transforms.

Throws when `name` is empty or not text, or when a config field has the wrong
type. Also throws on non-positive numbers, fractional `Attempts`, or
`AssumeDead` less than or equal to `AutoSave`.

### Config options

Every field is optional and falls back to the default.

| Field | Default | Meaning |
| :--- | ---: | :--- |
| `AutoSave` | `180` | Seconds between saves of a held key. |
| `LoadRepeat` | `10` | Seconds between re-reads while waiting for a key. |
| `FirstRepeat` | `5` | Seconds before the second read. |
| `StealAfter` | `40` | Seconds of waiting before a standing claim takes the key. |
| `AssumeDead` | `630` | Seconds of silence after which a holder is assumed gone. |
| `StartTimeout` | `120` | Seconds before `StartSessionAsync` gives up. |
| `MaxMail` | `1000` | Letters a key holds before the oldest are dropped. |
| `Attempts` | `4` | Tries per storage call before it is reported failed. |
| `Compress` | `false` | Whether the data travels packed. |
| `Messaging` | `true` | Whether a holder listens for a request to release. |
| `Validate` | none | Non-yielding `(data) -> (boolean, string?)` check run before writes. |

Packing raises effective capacity under the key size limit but makes stored
values unreadable in the DataStore browser and Open Cloud.

### `Store:Check`

`[Server]`

Runs the store's `Validate` check on some data, without writing anything.

```luau
function Store:Check(data: { [string]: any }): (boolean, string?)
```

**Returns**

`boolean` - `true` when valid or when no check exists. `string?` - failure
reason when refused.

A check that raises is treated as a refusal.

### `Store:StartSessionAsync`

`[Server]`

Takes a key, waiting out or taking over whoever holds it.

```luau
function Store:StartSessionAsync(key: string, params: Params?): Keep?
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | The key to take. At most 50 characters. |
| `params.Cancel` | `(() -> boolean)?` | Polled before each attempt; stops waiting when `true`. |
| `params.Steal` | `boolean?` | Takes the key immediately, whoever holds it. |

**Returns**

`Keep?` - The session handle, or `nil` when taking failed or packing failed.
Yields.

Throws when the key is empty, over 50 characters, or not text.

### `Store:GetAsync`

`[Server]`

Reads a key without taking it.

```luau
function Store:GetAsync(key: string): Keep?
```

**Returns**

`Keep?` - A read-only handle, or `nil` when empty or unreadable. Yields.

`Save` and `EndSession` throw on read-only handles; use `SetAsync` to write
them back.

### `Store:VersionQuery`

`[Server]`

Walks back through what a key held before, newest first.

```luau
function Store:VersionQuery(key: string, direction: Enum.SortDirection?, from: DateTime?, until_: DateTime?): Query
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | The key to walk back through. |
| `direction` | `Enum.SortDirection?` | `Descending` when left out. |
| `from` | `DateTime?` | The earliest version to include. |
| `until_` | `DateTime?` | The latest version to include. |

**Returns**

`Query` - Call `Query:NextAsync()` for each read-only `Keep`, then `nil`.
Yields. Stand-in stores return `nil` immediately.

### `Store:MessageAsync`

`[Server]`

Writes a change into a key, to be applied wherever the server holding it is.

```luau
function Store:MessageAsync(key: string, body: { [string]: any }): boolean
```

**Returns**

`boolean` - Whether the change was left waiting on the key. Yields.

Returns `false` when the key holds nothing or when the server is closing. Costs
two storage requests and one cross-server message.

### `Store:RemoveAsync`

`[Server]`

Forgets a key. There is no way back from this.

```luau
function Store:RemoveAsync(key: string): boolean
```

**Returns**

`boolean` - Whether it was forgotten. Yields.

Ends any local handle on the key first so nothing writes it back.

### `Store:CloseAsync`

`[Server]`

Ends every session this store holds on this server, and waits until each key
is given up or patience runs out.

```luau
function Store:CloseAsync(patience: number?): number
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `patience` | `number?` | Seconds to wait at most. `25` when left out. |

**Returns**

`number` - How many keys were still held when waiting ended. Yields.

Failed final writes keep retrying every `LoadRepeat` seconds until keys release
or `patience` runs out, and logs how many were still held. Other stores stay
unaffected, and this store keeps accepting new sessions afterwards.

Throws when `patience` is not a positive finite number.

### `Store.Reach`

`[Server]`

Reports how far storage can be reached from this server.

```luau
function Store.Reach(): "NotReady" | "NoInternet" | "NoAccess" | "Access"
```

Live servers report `Access`; Studio resolves probe reachability.

### `Store.AwaitReach`

`[Server]`

Waits until how far storage can be reached is known.

```luau
function Store.AwaitReach(): "NotReady" | "NoInternet" | "NoAccess" | "Access"
```

**Returns**

`Reach` - Same values as `Store.Reach`, or `NotReady` if unanswered after 20
seconds. Yields.

### `Store.IsStrained`

`[Server]`

Reports whether storage has been failing often enough to stop leaning on it.

```luau
function Store.IsStrained(): boolean
```

True once five calls fail within two minutes, and stays true for two minutes
after the last failure.

### `Store.IsClosing`

`[Server]`

Reports whether this server is on its way down and taking no new keys.

```luau
function Store.IsClosing(): boolean
```

### Store signals

| Signal | Fires with | When |
| :--- | :--- | :--- |
| `Store.OnTrouble` | `message`, `store`, `key` | A storage call failed. |
| `Store.OnStrained` | `strained` | Repeated failure started or stopped. |
| `Store.OnOverwrite` | `store`, `key` | A key held something this store cannot read. |

### Keep fields and signals

| Field | Type | Meaning |
| :--- | :--- | :--- |
| `Data` | `{ [string]: any }` | The live table. Write to it directly. |
| `LastSaved` | `{ [string]: any }` | A copy of what last reached storage. |
| `Key` | `string` | The key this handle holds. |
| `Users` | `{ number }` | Users associated with the key. |
| `Marks` | `{ [string]: any }` | Key metadata, at most 300 characters in total. |
| `Created` | `number` | When the key was first written. |
| `Updated` | `number` | When the key was last written, or `0`. |
| `Loads` | `number` | The load count this handle took the key at. |
| `Holder` | `{ Place, Job, Id }?` | Who held the key when this handle was made. |
| `Fresh` | `boolean` | Whether the key held nothing before this handle took it. |
| `Size` | `number` | Character length of the last encoded write (`0` until saved). |

| Signal | Fires with | When |
| :--- | :--- | :--- |
| `OnSave` | nothing | Before every write. |
| `OnLastSave` | `"Manual"`, `"External"` or `"Shutdown"` | Before the write that gives the key up. |
| `OnAfterSave` | `LastSaved` | After a write lands. |
| `OnSessionEnd` | nothing | Once the key is no longer this handle's. |

### `Keep:IsActive`

`[Server]`

Reports whether writing to this key still reaches storage.

```luau
function Keep:IsActive(): boolean
```

The answer is only good until the next yield.

### `Keep:Save`

`[Server]`

Saves now, rather than waiting for when the key would be saved anyway.

```luau
function Keep:Save(): boolean
```

Returns `false` when inactive, rejected by storage, or refused by `Validate`.
Concurrent saves asked before a write reads the key merge into one write.
Yields. Throws on a read-only handle.

### `Keep:EndSession`

`[Server]`

Saves one last time and gives the key up, so the next server does not wait.

```luau
function Keep:EndSession(): boolean
```

A second call returns `false`. When `Validate` refuses, the key still releases
with its prior stored value and returns `false`. When storage fails, the call
returns `false`, the key stays held, and the store retries automatically.
Yields. Throws on a read-only handle.

### `Keep:SetAsync`

`[Server]`

Writes back a key that was only read, releasing any session held on it.

```luau
function Keep:SetAsync(): boolean
```

Returns `false` when `Validate` refuses. Yields. Throws on a taken session
handle.

### `Keep:Reconcile`

`[Server]`

Fills in whatever the template gained since the key was last written.

```luau
function Keep:Reconcile()
```

Existing values are left alone.

### `Keep:AddUserId`

`[Server]`

Associates a user with the key for GDPR erasure matching.

```luau
function Keep:AddUserId(userId: number)
```

Throws when `userId` is not a number.

### `Keep:RemoveUserId`

`[Server]`

Removes a user association from the key.

```luau
function Keep:RemoveUserId(userId: number)
```

### `Keep:MessageHandler`

`[Server]`

Sets what deals with mail sent to the key from elsewhere.

```luau
function Keep:MessageHandler(handler: (body: { [string]: any }, done: () -> ()) -> ())
```

Queued letters deliver immediately on attach and after every save. Call `done`
to acknowledge each letter. Throws when `handler` is not a function.

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| Key length | 50 characters | Roblox |
| Key size | 4,194,304 characters | Roblox |
| Heavy key warning | 3,000,000 characters | `Twill` |
| Metadata size | 300 characters | Roblox |
| Letters per key | 1000 | `MaxMail` |
| Tries per call | 4 | `Attempts` |
| Tries per call while closing, including calls already retrying | 2 | Fixed |
| Wait for writes while closing (`BindToClose` / `CloseAsync`) | 25 seconds | Fixed |
