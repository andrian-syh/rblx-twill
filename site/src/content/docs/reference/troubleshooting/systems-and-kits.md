---
title: Systems and kits troubleshooting
description: Permissions, admin console, monetization, leaderstats, filtering, and kit issues
---

Errors and symptoms for game systems and Twill kits. See
[Troubleshooting](/reference/troubleshooting/) for all areas.

## Permissions

**Everyone reads as rank zero**

`Authorization.Configure` has not run, or ran after the check. A player whose
rank has not been decided reads as the lowest, so a check made too early refuses
rather than admits.

**`Authorization is already configured`**

`Configure` runs once, so that who is privileged cannot change while the server
is running.

**`Resolve errored for 'X': ...`**

Your resolver threw. The player keeps the rank `Users` or `Default` already gave
them.

**`could not read group 123 for 'X': ...`**

The group lookup failed. It is not remembered, so it is retried rather than
settled wrongly. Treat `nil` from `GetGroupStanding` as unknown, never as "not a
member".

**A promotion does not survive a rejoin**

`SetRank` lasts for the session only. Write it to [`Data`](/reference/data/) and
read it back in `Resolve` to make it permanent.

## Admin console

**F2 does nothing**

Nothing loaded Cmdr. It takes two requires: a server one that calls
`Twill.Admin.Configure`, and a client one that requires
`@game/ReplicatedStorage/Twill/Admin` by path.

**`attempt to yield across metamethod/C-call boundary`**

You reached `Twill.Admin` through the root table on a client. The module waits
for Cmdr's client half to replicate, and the lazy accessor on the root table is
not allowed to wait. Require the path directly. Once loaded, `Twill.Admin` works
normally.

**`[Twill] CmdrClient never appeared; the server must require Twill.Admin
first`**

The client waited for Cmdr's client half and it never arrived, because the
server never required `Twill.Admin`. The server require is what moves it into
`ReplicatedStorage`.

**Every command answers `Admin commands are closed`**

`Twill.Admin.Configure` has not been called. The gate refuses everything until
it is told who may do what, which is the only safe direction for that mistake.

**`Admin commands are not ready yet`**

The client has not yet received the rank settings through replication. It clears
on its own.

**`You are not allowed to use the console`** or
**`You are not allowed to run that`**

The first is the console floor, the second is that command's own required rank.
Both are checked again on the server whatever the client decided.

**`Too many commands at once. Wait a moment.`**

Submissions are metered per player. The log records who was turned away and how
many attempts went unreported.

**`Admin is already configured`**

`Configure` runs once, for the same reason as the other gates.

**Lines such as**
**`X banned Y from the experience permanently | ...`** or
**`X moved the log level from Info to Debug`**

The console's audit record. Every command that changes something writes who
ran it, what it changed and why, at `Warn` so it survives the default level.
Nothing is wrong; they are listed here only so they are not mistaken for faults.

**`X could not ban Y: ...`** or **`X could not unban Y: ...`**

The platform refused the ban or unban, and the console said so to the
moderator. The reason after the colon is the platform's own.

**A ban of `7d` lasts seven seconds**

Not from Twill's own `moderation` command, which reads durations exactly. This
is Cmdr's built-in `duration` type, which resolves units by fuzzy match. Check
which type your own command declares.

**`A big: value is whole digits, such as big:1500.`**

From `playerdata set`. The `big:` mark writes a
[big number](/reference/bignumber/), so what follows it has to be digits, with an
optional leading minus. Anything else is refused rather than stored as the text
`big:whatever`.

**`You cannot grant rank N; your own is M`**

From `rank set`. The console decides who may run what by rank, so granting one
at or above your own would hand out your own authority. The most anyone can
create is somebody strictly below themselves. `rank` also refuses to change your
own rank and to touch anybody already at your rank or above.

**`No store is configured, so there is nothing to save`**

From `saveall`, in a game that never calls [`Data.Configure`](/reference/data/).
Not a fault; a game without saved data has nothing for this command to do.

**`That is not a seed a round could have revealed`**

From `verifyroll`. The seed is not thirty-two bytes of hexadecimal, so it cannot
be one [`Random.Commit`](/reference/random/) produced. Check it was pasted
whole. A seed that is well formed but wrong reports a mismatch instead, which is
a different answer.

**`'X.Y' names a path. This action takes a whole key`**

From `repl freeze`, `unfreeze`, or `throttle`. Those name a whole replicated
key, and a dotted path is refused rather than acted on as if it were one. `repl
get` reads inside a key, and takes the path.

**`Nothing is held at 'X' for everybody`**

From `repl get`. Either nothing has written that key yet, or it was written with
`Replication.SetFor`, which gives each player their own copy. Read those with
`repl getfor <user> <key>`.

**`twill net` marks a remote `UNSERVED`**

It was declared and never handed to [`Net.Handle`](/reference/net/). A client
firing it reaches nothing, silently. This is the diagnosis, not a fault in the
console.

**A moderation command refuses with `X ranks as high as you do`**

Deliberate. Nobody may act on themselves or on anyone standing as high as they
do. The check covers targets present on this server, since somebody elsewhere
has no rank to compare.

## Monetization

**`no handler for product 123; leaving it unprocessed`**

No `HandleProduct` was registered for that id, so the receipt is left for Roblox
to redeliver. Register the handler and the pending purchase lands on its own.

**`product 123 was not granted to 'X': ...`**

Your grant handler threw, yielded, or left data that fails the store's
`Validate` check. Nothing it wrote is kept, and the receipt is answered as not
processed, so it is retried rather than lost. A handler that yields fails on
every retry: move the slow work into `Data.Defer`.

**`purchase 123 was not confirmed saved; Roblox will retry it`**

The reward was written but the save was not confirmed in time. The record of
what was granted is what makes that retry safe.

**`product 123 already has a handler`**

One handler per product. A second is refused rather than replacing the first,
since a silently replaced handler stops paying without saying so.

**A pass bought during play does not take effect**

It should, without any code from you. If it does not, the cache can be cleared
with `ForgetPasses`, but check first that the purchase actually completed.

**`could not check pass 123 for 'X': ...`**

The ownership check failed. It reads as not owned and is not remembered, so
it is asked again rather than settled against the player.

## Leaderstats

**A stat never appears**

The key it watches is not replicated, or the value is one no value object can
hold. A value that cannot be shown leaves the stat as it was rather than
clearing it.

**`leaderstat 'X' is already bound`**

Two systems bound a stat under the same name. Binding adds to the list
rather than replacing it, so names have to be unique across every caller.

**`Leaderstats.Bind expects a list of entries: ...`**

The list is malformed. The reason names the field that failed.

**A big number shows but never sorts**

The player list sorts `IntValue` and `NumberValue` only. See
[Count past the number limit](/guides/unbounded-currency/) for the way around
it.

## Filtering

**`Filter` returns `nil`**

The filter could not be reached. That is the designed behaviour: it never
returns the text that went in. Decide what to show instead, and never write
`Filter.ForBroadcast(text, id) or text`.

**`could not check text from 123: ...`** or
**`could not read filtered text from 123: ...`**

The platform call failed, or reading the result failed after the check
succeeded. Both answer `nil`.

**Filtering is being rate limited**

Filter once when text is submitted, store the result, and show the stored
result. Filtering on every draw exhausts the per-user limit and achieves
nothing.

## Trade kit

These come from the [Trade kit](/kits/trade/).

**`Trade.Configure needs Data configured first`**

`Trade.Configure` ran before `Data.Configure`. Configure `Data` first, in the
same `Init`.

**`kind 'X' needs Has, Take and Give`**

A kind of your own is missing one of its three functions. Use a built-in kind,
or supply all three.

**`kind 'X' has a Describe that is not a function`**

A kind's `Describe` must be a function taking the data and the id, or be left
out.

**`CanTrade errored: ...`**

Your `CanTrade` rule raised. The ask is refused, and the player is told trading
is not possible right now. Fix the rule; it should return `false` and a reason
instead of raising.

**Notice: `the offer changed; look at it again`**

A `Ready` or `Confirm` reached the server after one of the offers changed. The
player's view holds the changed offers, so they can ask again.

**Notice: `wait a moment before trading again`**

The player completed a trade less than `Cooldown` seconds ago.

**`trade X was made, but a save has not landed yet; it goes with the next one`**

The swap was made and both players' data changed, but a save did not confirm
within 20 seconds. The data is still held and saves with the next write. Nothing
needs undoing.

**`trade X failed: ...`**

Something raised while a trade was being completed, outside the swap itself.
When the swap had not run yet, nothing moved, and both players are told the
trade failed. When it had, the trade is shown as completed with `Saved` set to
`false`, and the data saves with the next write. The error names what raised.

**`Trade.X is client only; its server half decides trades`**

A client call such as `Trade.Request` ran on the server, from a require of the
client half by path. On the server, use `Twill.Kits.Trade`, which is the server
half there.

## Inventory and Wallet kits

These come from the [Inventory kit](/kits/inventory/) and the
[Wallet kit](/kits/wallet/). A change either kit turns down is not logged: the
call returns `false` and the reason, so print the second return value.

**`Inventory is used before Inventory.Configure`**

A call reached the kit before its setup ran. Call `Inventory.Configure` in an
`Init`, after `Data.Configure`. `Wallet is used before Wallet.Configure` means
the same for Wallet.

**`Default must name one of the containers`**

`Containers` lists more than one container and `Default` is missing, or names
none of them. Set `Default` to the container a call means when it names none.

**`an item needs a name of 1 to 64 characters with no dot`**

An item, container, or currency name is empty, too long, or holds a dot. A
replicated path is separated by dots, so a name cannot hold one.

**`at most 5 currencies can be tracked`**

More than 5 currencies set `Track = true`. The economy dashboard takes 5.

**`'Bag' is full`**

The change would take the container past its `Capacity`. Capacity counts
entries: one for each counted item, whatever its count, and one for each
one-of-a-kind item.

**`'Sword' is removed by the id of the one to remove`**

`Remove` or `Move` was given the name of a one-of-a-kind item. Pass the id that
`Inventory.Add` returned, or one read from the container's `Items`.

**`'Bag' is damaged`**

The saved field holds something other than the kit's own shape, from a write
made outside the kit. The kit refuses to change it. Repair the field by hand,
and pass `Inventory.Check` to `Validate` so it cannot be saved that way.

**`a transaction for 'X' yielded, so it was undone`**

The function given to `Data.Transact` yielded, so its changes were undone. Do
the yielding work before or after the transaction.

The client halves read nothing until `Inventory` and `Wallet` are listed under
`Replicate` in `Data.Configure`.

## Reward kit

These come from the [Reward kit](/kits/reward/). A claim, mend or collection
the kit turns down is not logged: the call returns `false` and the reason.

**`Reward is used before Reward.Configure`**

A call reached the kit before its setup ran. Call `Reward.Configure` in an
`Init`, after `Data.Configure`.

**`already claimed today`**

The track was claimed on this day already. The next claim opens at
`status.NextAt`. A server whose clock runs behind gives this answer too.

**`there is no broken streak to mend`**

The streak still holds, the track was never claimed, or the player claimed
after the break, which ends the old streak.

**`already collected this session`**

`Reward.Offline` was called a second time for the same player on this server.
Time away is collected once per session.

**`the reward was not granted`**

`Grant`, `Mend` or `Offline.Grant` returned something other than `true` and
gave no reason. Return `false` and a reason, so the caller sees why.

A client reads every track as never claimed until `Reward` is listed under
`Replicate` in `Data.Configure`.
