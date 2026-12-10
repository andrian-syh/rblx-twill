---
title: Add an admin console
description: Open Cmdr behind a rank gate, and add commands of your own
---

Use [`Admin`](/reference/admin/) to give moderators and developers an in-game
Cmdr console behind a server-enforced rank gate. Left unconfigured, Cmdr has no
built-in permission gate. Twill refuses every command until `Admin.Configure`
runs, and the server verifies every caller's rank again after the client check.

Prerequisites: [`Lifecycle`](/reference/lifecycle/) for boot ordering and
[`Authorization`](/reference/authorization/) for player ranks.

## Two requires

The console needs one require on the server and one on the client. Neither side
replaces the other.

```luau title="ServerScriptService/Main"
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ServerScriptService/Twill")
local Ranks = require(ReplicatedStorage.Shared.Ranks)

-- Moves Cmdr's client half into ReplicatedStorage and opens the gate.
Twill.Admin.Configure({
	MinimumRank = Ranks.Moderator,
})
```

:::caution[Require the path directly on the client]
Accessing `Twill.Admin` through the root table on a client fails with
`attempt to yield across metamethod/C-call boundary`. The module waits for
Cmdr's client half to replicate, and the lazy accessor on `Twill` cannot yield.
Require `@game/ReplicatedStorage/Twill/Admin` first; once loaded, `Twill.Admin`
works normally.
:::

```luau title="ReplicatedStorage/Client/Controllers/AdminController"
-- Installs the GUI and binds F2. Requiring the module completes client setup.
require("@game/ReplicatedStorage/Twill/Admin")
```

If `F2` does nothing in Play Solo, check that both requires ran.

## Set who may run what

`MinimumRank` has no default, so leaving it out raises an error. Any command
not listed in `Commands` uses `MinimumRank`.

:::danger[Until `Configure` runs, everything is refused]
Before `Admin.Configure` runs, callers receive `Admin commands are closed`. Set
`MinimumRank` explicitly during `Init` so only intended ranks gain access.
:::

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Admin.Configure({
	-- Floor for opening and running commands.
	MinimumRank = Ranks.Moderator,

	-- Per-command overrides, above or below MinimumRank.
	Commands = {
		ban = Ranks.Admin,
		announce = Ranks.Moderator,
		playerdata = Ranks.Owner,
	},

	-- true for all Cmdr built-ins, false for none, or a list of names.
	DefaultCommands = { "kick", "teleport", "respawn" },
})
```

`DefaultCommands = true` registers every Cmdr built-in, including `ban`,
`unban`, and `exit`.

## What the gate checks first

Three checks run before Cmdr parses a command line:

- **Rank.** Anyone below the lowest rank of any configured command is refused.
- **Rate.** Submissions are metered per player to block floods.
- **Length.** Input longer than 8000 characters is rejected.

This order protects web quota. Cmdr validates arguments before running a
command, and its built-in player argument types look up usernames through
Roblox. Screening rank and rate first stops unprivileged callers from burning
web quota on commands that would fail later.

Every executed command logs who ran it and the raw command text.

## Add your own command

A command is a definition module optionally paired with a `Server` module that
never replicates to clients.

```luau title="ServerScriptService/AdminCommands/givecoins"
return {
	Name = "givecoins",
	Aliases = { "give" },
	Description = "Add coins to a player.",
	Group = "Admin",
	Args = {
		{ Type = "player", Name = "target" },
		{ Type = "integer", Name = "amount" },
	},
}
```

```luau title="ServerScriptService/AdminCommands/givecoinsServer"
local Twill = require("@game/ServerScriptService/Twill")

return function(context, target, amount)
	-- "main" targets the primary profile; branches use their own names.
	local outcome = Twill.Data.Edit(target.UserId, "main", "Coins", amount)

	return `{outcome}: {target.Name}`
end
```

Register the command folder once during `Init`. Register custom argument types
with `Twill.Admin.RegisterTypes` before registering commands that use them.

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Admin.Register(script.Parent.AdminCommands)
```

The definition replicates so clients get autocomplete; the `Server` module
stays in `ServerScriptService`.

## Built-in Twill commands

Twill includes nine built-in commands that respect the rank gate. Set
`TwillCommands` in `Configure` to choose which ones register; omitted commands
never replicate to clients.

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Admin.Configure({
	MinimumRank = Ranks.Moderator,
	TwillCommands = { "twill", "loglevel" },
})
```

**`moderation`** kicks, bans, and unbans in the current place or across the
experience using Roblox's ban API. It blocks moderators from removing themselves
or anyone at or above their own rank. Lifting a ban uses the same rank check.

**`playerdata`** reads and writes through
[`Data.Edit`](/reference/data/#remote-edits-and-replication),
reaching offline players or players on other servers. Remote writes report back
as queued. Reads print aligned rows, or indented JSON past forty values.

**`twill`** prints runtime diagnostics: booted services and their order,
declared remotes and handlers, network traffic, data status, and replication
state. `twill all` prints every section; `twill traffic` prints byte totals,
average kbps, refusals by reason, and the top five remotes.

**`loglevel`** reads or sets the server [log level](/reference/log/). Raising
the level above `Info` silences command audit logs, so restrict this command to
a rank you trust with the audit trail.

**`repl`** inspects [replicated state](/reference/replication/) with `repl get`
and `repl getfor`, and runs `freeze`, `unfreeze`, or `throttle` on noisy keys.

**`rank`** reads or overrides a player's rank for the current session. It
refuses to change your own rank, modify anyone at or above your rank, or grant
a rank at or above your own.

**`pass`** checks whether a player owns a game pass, and `pass forget` clears
cached ownership. The `pass` command loads `Monetization` lazily only when
invoked, so configuring `Admin` with Twill's commands no longer overrides a
custom `MarketplaceService.ProcessReceipt` handler. Keep `"pass"` out of
`TwillCommands` if your game sets `ProcessReceipt` itself and an admin could run
`pass`.

**`saveall`** requests an immediate save for every open data session on the
server without waiting for confirmation.

**`verifyroll`** checks a revealed seed against a published
[round](/reference/random/) commitment.

`moderation` uses Twill's `moderationDuration` type (`7d` for seven days,
`1h30m` for ninety minutes) and rejects unrecognised units instead of fuzzy
matching. Cmdr's built-in `duration` type uses fuzzy matching and can read `7d`
as seven seconds, so check which type custom commands declare.

## Run a command as the server

`Admin.Run` executes a command with no player executor and bypasses rank checks.
Use it for server-side automation.

:::danger[Never route player input into `Run`]
`Admin.Run` skips the rank, rate, and length checks. Any text from a player must
go through the console remote.
:::

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Admin.Run("announce Round starting")
```

## Change the activation key

On the client, call `SetActivationKeys` on `Admin.Cmdr`:

```luau
local Admin = require("@game/ReplicatedStorage/Twill/Admin")

Admin.Cmdr:SetActivationKeys({ Enum.KeyCode.F4 })
```

`Admin.Cmdr` exposes Cmdr v1.13.0 on both sides. Register hooks through
`Admin.Cmdr.Registry:RegisterHook` to avoid deprecation warnings.

## Client checks are a courtesy

Required command ranks replicate via [`Replication`](/reference/replication/) so
the client console refuses unauthorised commands immediately. The server still
enforces the rank check again before running any command.

## Verify it works

1. Join Play Solo with a rank at or above `MinimumRank` and press `F2` (or your
   custom activation key).
2. Run a configured command such as `twill all` or `givecoins` and confirm the
   expected output appears and the server log records who ran it.
3. Lower your rank below `MinimumRank` via `Authorization.SetRank` and confirm
   the console refuses further commands on both client and server.
