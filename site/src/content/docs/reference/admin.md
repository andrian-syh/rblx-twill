---
title: Admin
description: In-game admin commands behind a rank gate, on top of Cmdr
---

```luau
local Twill = require("@game/ServerScriptService/Twill")
Twill.Admin.Configure({
	MinimumRank = Ranks.Moderator,
	Commands = { moderation = Ranks.Admin },
})
```

`Twill.Admin` wraps [Cmdr](/reference/bundled-packages/) with a rank gate, so
who may run what is decided by [`Authorization`](/reference/authorization/)
rather than by a list Cmdr keeps of its own.

For setting one up and writing commands, see
[Add an admin console](/guides/admin-console/).

## Setup and requires

The console needs two requires: one on the server, and one on the client. The
server require moves Cmdr's client half into `ReplicatedStorage`. The client
require installs the GUI and activation key:

```luau
local Admin = require("@game/ReplicatedStorage/Twill/Admin")
```

Require that path directly on the client rather than using `Twill.Admin`. The
client module waits up to 30 seconds for Cmdr's client half to replicate, and
the `Twill` root resolves submodules inside a metamethod that cannot yield. Once
loaded, `Twill.Admin` works like any other module.

## Rank and rate gates

Three checks run before a command line is parsed: input length, caller rank,
and a per-player rate limit.

Cmdr validates arguments before running a command, and built-in player types
resolve usernames through Roblox web APIs. Screening first keeps low-rank
callers from spending web quota on lines that would be refused anyway. Refusals
are logged at most once every five seconds per player with the suppressed count.

A second gate checks the caller's rank against the specific command. Every
command that runs is logged at `Info` with who ran it and the raw command line.

The gate refuses everything until `Configure` runs (`Admin commands are
closed`). `MinimumRank` is required and has no default.

The rank map reaches clients through [`Replication`](/reference/replication/)
so the client console can refuse early as a courtesy. The server checks rank
again before running any command.

## Custom commands

A command is a pair of modules named `X` and `XServer`: the definition shared
with clients, and the server handler that never leaves the server.

A command whose first argument is an action often needs different follow-up
arguments per action. `Twill.Admin.Arguments` builds those dynamic arguments,
and Twill's `moderation`, `playerdata`, `repl`, `rank`, and `pass` commands use
it.

```luau
local Arguments = require("@game/ReplicatedStorage/Twill/Admin/Arguments")

local FOLLOWING = {
	kick = { REASON },
	ban = { REASON, DURATION },
}

local following = Arguments.Following(FOLLOWING)

Args = { action, target, following(1), following(2) }
```

Cmdr treats an argument function returning `nil` as the end of the argument
list. `Arguments` lives in `ReplicatedStorage` because Cmdr moves command
definitions next to its own on both sides.

## Built-in commands

Twill adds nine commands behind the rank gate. None are gameplay commands such
as `fly`, `speed`, or `godmode`.

### `moderation`

Kicks, bans, and unbans, in this place or across the experience. Roblox keeps
the ban record, enforces the duration, and handles rejoin attempts.

A moderator cannot act on themselves or on anyone of equal or higher rank,
including when lifting a ban. Users on this server use their live rank; users
away from this server use the rank in `Users`, so list owners and
administrators there. A rank only `Resolve` decides is unknown while away, and
that user can be acted on by anyone permitted to run `moderation`.

Durations are parsed strictly (`7d` is seven days, `1h30m` is ninety minutes),
and unrecognised units are refused. Cmdr's stock `duration` type uses fuzzy
matching and can read `7d` as seven seconds, so check which type custom commands
declare.

### `playerdata`

Reads and writes through
[`Data.Edit`](/reference/data/#remote-edits-and-replication),
reaching offline players one user at a time.

| Action | Answers |
| :--- | :--- |
| `get` | What a scope holds, or one field of it. |
| `set` | Writes one field, here or wherever the user is. |
| `reset` | Puts a field or a scope back to the template. |
| `versions` | Up to five earlier versions of a scope, newest first. |
| `status` | Who holds each scope, and what storage is doing. |
| `save` | Writes a user now, for somebody on this server. |

`get` prints one row per value up to 40 values, switches to indented JSON up to
200, and asks for a path past 200. In Studio it also prints the full value to
the output; live servers skip output logging so player data stays out of logs.

`status` reports the holding server, session count, time since last write, and
storage health. `versions` reads up to five prior snapshots without changing
data.

`set` parses JSON where valid (`500`, `true`, `{"Owned":true}`) and keeps plain
strings as text. [Big numbers](/reference/bignumber/) are checked first:

| Typed | Stored |
| :--- | :--- |
| `big:1500` | A big number, whatever its size |
| `123456789012345678901234567890` | A big number (too large for an ordinary number) |
| `1500` | An ordinary number |

Use `big:` when writing small values into a big-number field so the stored
limb table keeps its shape. Unmarked integers promote only when an ordinary
`number` cannot hold them exactly (`9007199254740993` promotes;
`9007199254740992` stays ordinary). `get` prints big numbers as `big:` followed
by all digits for round-trip pasting into `set`.

### `twill`

Reports what this server is running without modifying state.

| Topic | What it shows |
| :--- | :--- |
| `version` | The installed version, from `Twill.Version`. |
| `services` | Every booted service in order, and any boot failure. |
| `net` | Every declared remote, its signature, and whether it is served. |
| `data` | Whether a store is configured, and its known branches. |
| `replication` | Replicated key count and messages sent. |
| `all` | Each of the above in turn. The default. |

A remote marked `UNSERVED` was declared without a
[`Net.Handle`](/reference/net/) handler.

### `loglevel`

Reads or sets the server's [log level](/reference/log/) for the session. Raising
the level above `Info` silences command audit records as well, so restrict this
command to ranks trusted with the log.

### `repl`

Reads and throttles [replicated state](/reference/replication/).

| Action | What it does |
| :--- | :--- |
| `get <key>` | Shows shared state at a key or dotted path. |
| `getfor <user> <key>` | Shows one player's copy for `SetFor` keys. |
| `freeze <key>` | Stops sending further updates for that key. |
| `unfreeze <key>` | Resumes sending from the key's current value. |
| `throttle <key> [interval]` | Sets send interval, or unthrottles when omitted. |

`freeze`, `unfreeze`, and `throttle` require a whole key name and refuse dotted
paths.

### `rank`

Reads a player's [rank](/reference/authorization/) or overrides it for this
session only. Refuses changing your own rank, changing anyone of equal or
higher rank, and granting a rank at or above your own.

### `pass`

Checks whether a player owns a game pass or clears cached ownership so
[`Monetization`](/reference/monetization/) asks Roblox again. The `pass`
command loads `Monetization` lazily only when executed, so registering Twill's
commands no longer claims `MarketplaceService.ProcessReceipt`.

Purchases made in the current session are already cached as owned; use `forget`
when ownership changed externally.

### `saveall`

Requests an immediate save for every open [data](/reference/data/) session on
this server and returns before writes finish. Use `playerdata save` to wait on
one player.

### `verifyroll`

Checks a revealed seed against its published commitment using
[`Random.Verify`](/reference/random/#randomverify). It proves the seed was
committed before the draw, not how the game applied the result.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Admin.Configure` | `[Server]` | `()` | Set ranks, commands, and open the console |
| `Admin.Register` | `[Server]` | `()` | Register commands from a container |
| `Admin.RegisterTypes` | `[Server]` | `()` | Register argument types from a container |
| `Admin.Run` | `[Server]` | `string` | Run a command as the server |
| `Admin.Cmdr` | `[Server]` \| `[Client]` | `Cmdr` | Access the bundled Cmdr instance |

### `Admin.Configure`

`[Server]`

Sets who may run which command, and opens the console.

```luau
function Admin.Configure(config: Config)
```

**Config**

| Field | Type | Description |
| :--- | :--- | :--- |
| `MinimumRank` | `number` | The floor for opening the console. Required. |
| `Commands` | `{ [string]: number }?` | Per-command ranks, above or below the floor. |
| `DefaultCommands` | `(boolean \| { string })?` | `true` for Cmdr built-ins (`ban`, `unban`, `exit`), `false` for none, or a list of names. |
| `TwillCommands` | `(boolean \| { string })?` | Same three shapes for Twill's built-ins. `true` when omitted. |

Call once during `Init`. Throws on a second call or when `MinimumRank` is
missing.

Twill's commands register when `Configure` runs. Any command omitted from
`TwillCommands` is not registered or replicated to clients, and registering
`pass` does not load `Monetization` until `pass` is executed.

```luau
TwillCommands = { "twill", "loglevel" },
```

### `Admin.Register`

`[Server]`

Registers every command in a container.

```luau
function Admin.Register(container: Instance)
```

### `Admin.RegisterTypes`

`[Server]`

Registers every argument type in a container.

```luau
function Admin.RegisterTypes(container: Instance)
```

Register types before the commands that reference them so commands receive
already-parsed values.

### `Admin.Run`

`[Server]`

Runs a command line as the server itself, answering to no rank.

```luau
function Admin.Run(text: string): string
```

**Returns**

`string` - Whatever the command replied. Yields.

Throws when given anything other than a string. Never pass player input to
`Admin.Run`; player commands must go through the console gate.

### `Admin.Cmdr`

`[Server]` | `[Client]`

Cmdr itself, on both sides. The bundled version is v1.13.0.

```luau
Admin.Cmdr
```

Call registry methods through `Admin.Cmdr.Registry`. Calling one on `Cmdr`
directly logs a deprecation warning.

Press F2 to open the console. On a client, `Admin.Cmdr:SetActivationKeys`
changes the key.

## Limits

| Limit | Value |
| :--- | ---: |
| Command line length | 8000 characters |
| Submissions per player | 4 per second |
| Refusal reports | 1 per 5 seconds, per player |
| Rows before `playerdata get` switches to JSON | 40 |
| Rows before it asks for a path | 200 |
| Versions `playerdata versions` reads | 5 |
