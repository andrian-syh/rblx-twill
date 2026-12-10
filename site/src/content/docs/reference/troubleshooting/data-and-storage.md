---
title: Data and storage troubleshooting
description: Player sessions, Store locks, cross-server messaging, configs, and Studio issues
---

Errors and symptoms for [`Data`](/reference/data/),
[`Store`](/reference/store/), cross-server modules, experience configs, and
Studio tooling. See [Troubleshooting](/reference/troubleshooting/) for all
areas.

## Player data

**`could not open a session for 'X'`**
and the player is kicked with `Your saved data could not be loaded.`

The session would not open. Usually the DataStore API is having trouble, or a
migration step threw. Look for the `[Twill.Data]` lines above it.

**Players are kicked with `Your data session was claimed by another server.`**

Normal when someone changes servers faster than the old session is released.
Their branches are freed at the same moment.

**`player gate errored for 'X': ...`**
and the player is kicked with `This server failed to load your session.`

The player gate itself threw, rather than the session failing to open. If the
gate is `Data.Gate`, the cause is above it in the log; if it is your own gate,
the error is in it.

**`Data.Gate used before Configure`**

`Lifecycle.SetPlayerGate(Data.Gate)` ran before `Data.Configure`. The same
message exists for `GetOffline`, `Edit`, and `Reset`.

**`Data is already configured`**

`Configure` runs once. Configuring twice would change the shape of stored data
underneath a running server.

**`a branch cannot be named 'main'`**

`main` is the scope name for the primary profile, so a branch cannot take it.

**`Data has no branch named 'X'`**

The name does not match anything in `Branches`. `Data.ListBranches()` reports
what exists.

**`Data.Edit` answers `"unsupported"`, with**
**`X.Y for 123 holds Z; run it through Twill.Serialize.Encode first`**

The value holds something a DataStore cannot store. Encode it, or fix the shape
of its keys. See [Store Roblox values safely](/guides/storing-roblox-values/).

**`Data.Edit` answers `"unknown"`**

No scope answers to that name. The primary profile is `"main"`, not `"Data"`;
`Data` is the replication key, which is a different thing.

**`Data.Edit` answers `"blocked"`**

Something along the path is held by a value that is not a table, so the write
would have to overwrite it. Nothing was written.

**`Data.Edit` answers `"queued"` and the change never lands**

That is the truth rather than a fault: the user is not on this server, so the
edit waits for a server that holds them. For a user who never returns, it never
lands.

**`could not post an edit for 123: ...`**, and `Data.Edit` answers `"failed"`

The user's session is held by another server, and the message carrying the edit
to it could not be sent. Nothing changed. Try again; the reason names what the
platform refused.

**`applied a queued edit to 'X'`**

Informational. An edit aimed at this player from elsewhere has arrived.

**`dropped a queued edit to 'X': refused`**

An edit sent from another server arrived, but the scope's `Validate` check
refused the result, so nothing changed. `blocked` in the same place means a step
along the path is not a table.

**`an edit to 'X' in 'Y' was refused, so nothing changed: ...`**

`Data.Edit` or `Data.Reset` tried the change on a copy, and `Validate` refused
it. The call returned `"refused"`, and the live data is untouched.

**`could not read 123: ...`** or
**`stored data for 123 could not be upgraded: ...`**

`GetOffline` failed to read, or the stored data failed a migration. It answers
`nil` rather than a partial profile.

**`could not open branch 'X' for 'Y'`**

The branch session would not open. Every caller waiting on that load is answered
with `nil` rather than left waiting.

**`stored data is at version N, past the M this server upgrades to; its version
is left alone`**

The profile was written by a newer server than this one. It is read as it stands
and its version is not moved backwards. Roll the place forward rather than
migrating down.

**Data changes are not saving**

Check three things in order: that you mutated the table `Data.Get` returned
rather than a copy of it, that `Data.IsReady(player)` is true, and that Studio
Access to API Services is enabled.

**`'X' migration to version N failed: ...; their stored data was left exactly
as it was`**

A migration step raised. The player was kicked, and the steps ran on a copy, so
nothing they had is lost or half converted. Fix the step, and the next load runs
it again from the version the data carries.

**`storage cannot be reached from this Studio session (...); player data lives
in memory ...`**

Studio Access to API Services is off, or Studio is offline. Players load from
the template, and nothing is saved when the session stops.

## Storage

These come from [`Store`](/reference/store/), underneath `Data`. Most of them
name a key rather than a player.

**`'X' was taken again here, so what was held before it can no longer be
written`**

The same key was opened twice on this server, and the earlier handle is now
inert. Whatever held it should let it go; the newer session owns the key.

**`'X' in 'Y' was not written, and keeps what it held before: Validate refused
it: ...`**

The store's `Validate` check refused what the key holds, so the save was skipped
and the last good data stays stored. A check that raised reads
`Validate raised an error: ...`. Until the data passes again, no later save
lands either, so find what put it in that state.

**`'X' in 'Y' was not written, and keeps what it held before: 'F' holds ...,
which storage cannot keep`**

The data holds a value a DataStore cannot store, at the field named. The save
was skipped before storage was asked, and the last good data stays stored. No
later save lands until the value is gone. Encode it with
[`Serialize`](/reference/serialize/) or remove it.

**`'X' in 'Y' holds N of the 4194304 characters a key may hold; storage refuses
a write past that`**

The key is past 3,000,000 characters. Saves still land, but one past the limit
fails, and every save after it. Trim what the key holds, move part of it to a
[branch](/reference/data/), or turn `Compress` on for the store.

**`'X' in 'Y' could not be written: ...`**

A save was refused, and the reason says which of the two applies: another server
holds the key now, or the key no longer holds anything this store wrote. Neither
is retried, because retrying would write over whoever holds it.

**`'X' could not be taken within N seconds`**

The session did not open inside `StartTimeout`. The usual cause is a server that
has not yet released the key, and the usual outcome for a player is the load
failing rather than waiting longer.

**`'X' holds something this store cannot read, and was left alone`**

The key holds a value that is neither a Twill envelope nor a ProfileStore one.
Nothing is overwritten, because overwriting is how data is lost. Read it with
`playerdata versions` before deciding what it was.

**`'X' could not be packed to be written, so it was not taken`**

`Compress` is on for the store and the data could not be packed. The key is
left as it was. Look for a value `Compress` refuses, such as a cyclic table.

**`storage is failing repeatedly; the last of it was '...'`**

The DataStore has refused several requests in a row. Twill backs off and keeps
trying. Check the Roblox status page before changing anything.

**`storage cannot be written from here (...); nothing will be saved`**

The reach probe answered that this place cannot write. In Studio this is Studio
Access to API Services being off.

**`storage never said whether it could be reached; carrying on as though it
can`**

The probe itself did not answer in time. Saving is attempted anyway, because
refusing to try is worse than trying and failing.

**`N key(s) were still being written when this server closed`**

Shutdown (or `Store:CloseAsync`) keeps retrying each remaining key's last write
every `LoadRepeat` seconds until it is given up or the 25 seconds run out, and
logs how many keys were still held. Those writes may not have landed, usually
because storage kept failing or a large profile took too long to save.

## Cross-server and configs

These come from [`Shared`](/reference/shared/),
[`Teleport`](/reference/teleport/), [`Board`](/reference/board/), and
[`Config`](/reference/config/).

**`a message on 'X' was not published: ...`**

`Shared.Publish` ran out of tries, or this server's publishing allowance stayed
full for the whole wait. Messages are best effort, so nothing that matters may
depend on one arriving.

**`not listening to 'X': this server is at its subscription allowance`**

The server already holds as many subscriptions as its player count allows. Close
subscriptions you no longer need; each one is released when its owner bag
closes.

**`not listening to 'X': ...`** with any other reason

Subscribing failed after its retries, usually because the subscribe request
allowance for the minute was spent or the platform was unavailable.
`Shared.Subscribe` answered `nil`; call it again later.

**`a listener on 'X' failed and was stepped over: ...`**

Your `Subscribe` callback threw for one message. The subscription stays open
and the next message is delivered as usual.

**`'X' in 'Y' was not written: ...`** from `Twill.Shared`

A memory store write failed after its retries. A reason naming
`DataStructureMemoryOverLimit` means the experience's memory quota is full:
shorten lifetimes or remove entries you no longer need.

**`N player(s) could not be sent to X: ...`** or
**`'P' could not be sent to X (Flooded): ...`**

A teleport failed after its retries, or the platform turned a player down for a
reason waiting cannot fix. `Teleport.OnFailed` fires for each player, with the
`Enum.TeleportResult`.

**`a server of X could not be reserved: ...`**

A send with `Reserve = true` could not reserve a server of that place after its
retries, so nobody was sent. `Teleport.Send` answered `false` and
`"a server could not be reserved"`.

**`'P' arrived carrying data, but Token is not configured to read it`**

The destination place never called `Token.Configure`. Every place in the
experience that receives data needs the same secret.

**`'X' on 'Y' was not written and waits for the next try: ...`**

A leaderboard write failed. The change stays queued, merged with anything asked
for since, and goes again on the next flush.

**`'X' could not be read; the last read stands: ...`**

A leaderboard read failed. `Top` keeps answering the previous read, and the
next timed read tries again.

**`N board(s) were still being written when this server closed`**

The 25 seconds the server gives boards on shutdown ran out while a write was
still under way. The line above it names each board's lost changes, when
any were left.

**`3 change(s) to 'X' were not written before the deadline and are lost`**

The server closed, or the board was destroyed, and those changes could still not
be written after 25 seconds of retries: storage kept failing, or the ordered
write budget was spent. Write less often with a larger `Flush`, or keep fewer
boards.

**`configs could not be loaded (...); defaults stand in while this keeps
trying`**

Experience configs are unreachable, usually because the place is not published
or configs have never been created. Every key reads its default until they
arrive.

**`configs for 'P' could not be loaded (...); they read the shared ones`**

The per-player configs for `P` could not be fetched, so that player reads the
values every player shares, including any experiment they would have been in.

**`configs could not be refreshed: ...`**

A newer set of configs was announced but could not be taken in. The values
already held stay in force until the next update succeeds.

**`'X' was delivered as a string but its default is a number; the default is
used`**

A published config value has a different type from the default declared for
it. Fix the value in the Creator Hub, or the default in `Config.Configure`.

**`ConfigService: Config value not found for key "X"`**

Written by the engine, not by Twill, when a declared key has no published
value. The default is used. Create the key in the Creator Hub to silence it.

## Studio and tooling

**Edits to a module appear to have no effect**

The Edit-mode VM caches modules between executions. After editing a module's
source, verify through a playtest, not through the command bar.

**Studio disconnects repeatedly while testing**

Test code that connects to a global service and then destroys its own folder
leaves the connection alive. `:Destroy()` on a parent does not disconnect a
connection to `Players`. Close and reopen the place to clear the Edit VM, and
put the connection in a [`Scope`](/reference/scope/) bag.

**Data does not persist between playtests**

Enable Studio Access to API Services under Game Settings, Security.
Without it Studio cannot reach a DataStore, so `Data` runs on stand-in stores
and every session starts from the template.

**`a transform cannot yield; storage refuses one that does`**

A stand-in store ran a transform that waited. Real storage refuses the same
transform, so this is caught in Studio rather than on a live server. Most often
it is a `Validate` function that calls something which yields. Make it finish
without waiting.

**`Discord refuses requests from Roblox game servers ...`**

[`Error.Install`](/reference/error/#webhook) was given a Discord webhook
directly. Reports arrive from Studio and not from a live server. Post through a
proxy that forwards to Discord.

**Purchases cannot be tested**

They cannot be simulated in Studio. Publish to a private test place and buy with
a real account.
