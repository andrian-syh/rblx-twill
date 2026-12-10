---
title: Core and boot troubleshooting
description: Installation errors, module requires, Lifecycle boot failures, and core module warnings
---

Errors and symptoms for Twill installation, `Lifecycle` boot, and core utility
callbacks. See [Troubleshooting](/reference/troubleshooting/) for all areas.

## Installation and requires

**`[Twill] ServerScriptService.Twill.Net is missing; the server half is not
installed`**

`ServerScriptService.Twill` is absent or renamed. Both modules are required,
and the names matter because Twill finds its own server half by name.
The module named in the message is whichever one was needed first. See
[Installing Twill](/getting-started/installation/).

**`[Twill] ServerScriptService.Twill.X is missing;
ServerScriptService.TwillServer is from Twill 1, so replace it with
ServerScriptService.Twill`**

A Twill 1 server folder is installed and the Twill 2 server module is not.
Install both modules from the release and delete `TwillServer`. See
[Before upgrading](/news/v2-0-0/#before-upgrading).

**`[Twill] ReplicatedStorage.Twill is missing; install both halves from the
same release`**

`ServerScriptService.Twill` was required, but the shared module beside it is
absent or renamed.

**`[Twill] ReplicatedStorage.Twill is X but ServerScriptService.Twill is Y;
install both halves from the same release`**

The two modules come from different releases, usually after updating only one.
Replace both from the same `.rbxm`.

**`ServerScriptService.TwillServer is left from Twill 1 and is no longer read;
delete it`**

Twill 2 is installed and working, and the old server folder is still there.
Nothing reads it; delete it.

**`[Twill] 'X' is not an installed kit`**
or **`..., or has no client half`** on a client

No kit under `Kits` answers to that name on this side. Check the spelling, and
that the kit's halves sit in `Twill.Kits` in `ReplicatedStorage` and, for a kit
with server logic, in `ServerScriptService`.

**`[Twill] 'X' is not a Twill module, or is server only`** on a client, or
**`[Twill] 'X' is not a Twill module`** on the server

Either the name is misspelled, or you reached a server-only module from the
client. Anything holding saved data, purchases, filtering, unpredictable draws,
or signed secrets never exists on a client. The [module reference](/reference/)
marks which is which.

**`[Twill] Net.Handle is server only`** and the same for
`Authorization.Configure`, `Authorization.SetRank`, `GetGroupStanding`,
`InGroup`, `Admin.Configure`, `Admin.Register`, `Admin.RegisterTypes`,
`Admin.Run`

The module itself exists on the client, but this particular member does not.
Reading a rank on a client is fine; deciding one is not.

**`Lifecycle.SetPlayerGate is server only`**

The client has no player pipeline, because there `PlayerAdded` means somebody
else joined.

**Nothing happens at all, and there is no message**

Nothing required Twill. A module that is never required never runs, which most
often bites on the client: see
[Networking and replication](/reference/troubleshooting/networking-and-replication/)
and [Admin console](/reference/troubleshooting/systems-and-kits/#admin-console).

## Boot and Lifecycle

**A service never boots, and nothing is reported**

It must be a direct child of a folder passed to `Start`, must be a
`ModuleScript`, and must return a table. A module returning anything else is
skipped silently, which is what keeps a helper module sitting beside a service
from booting as one.

Check `Lifecycle.GetBootOrder()` for what was actually discovered.

**`'X' at Y is a folder; pass it to Start to boot what is inside it`**

Nesting a folder inside a service folder does not extend the search. Pass the
inner folder to `Start` as well:

```luau
Twill.Lifecycle.Start({
	ServerScriptService.Services,
	ServerScriptService.Services.Combat,
})
```

**`duplicate service name 'X' at Y; skipped`**

Services are looked up by name, so names must be unique across every folder
passed to `Start`. The second one found is ignored.

**`failed to load X: ...`**

The module threw while being required, before any hook ran. This is ordinary
Luau error: read the message after the colon.

**`'X' errored in Init: ...`** or **`'X' errored in Start: ...`**

The hook threw. The rest of the boot carries on unless the service is marked
`Critical`.

**`SetPlayerGate called after Start; players already joined were not held`**

The gate was installed too late to hold the players already on the server. Set
it during `Init`.

**`Start called more than once; ignoring`**

`Lifecycle.Start` runs once per side. If you need more folders, pass them all in
one call as a list.

**A service sees another service that is not ready**

You called it from `Init`. Move the call to `Start`, which runs only after every
`Init` has finished.

**A `Start` hook depends on another `Start` having finished, and sometimes
fails**

Each `Start` runs on its own thread, so boot order decides when one begins,
never the order in which they finish. Have the later one ask for what it needs
rather than assume it exists.

**`Lifecycle.Get has no service named 'X'`**

`Lifecycle.Get` was given a name that was never discovered. Usually a typo, and
occasionally a service that failed to load earlier in the same run.

**`refusing players: ...`**
and everyone is kicked with `This server failed to start.`

A service marked `Critical` threw in `Init` or `Start`. The reason is in the
log line, in the kick message and in `Lifecycle.GetFailure()`. Players arriving
afterwards are kicked on sight until the server is replaced.

**`boot failed: ...` on the client, and nothing else runs**

The same failure on the client, where there is nobody to kick. The client boot
stops there.

## Core modules

These come from code of yours that a Twill module called and caught. The rest of
the work carries on, and the trace after the colon points at your function.

**`a cleanup failed and was stepped over: ...`** from `Twill.Bag`

Something a bag closed threw while closing: a function you added, or a
`Destroy` method. The bag closed everything else.

**`a listener failed and was stepped over: ...`** from `Twill.Signal`

A listener threw. Every other listener of that firing was still called.

**`a firing was cut short by a fault in the dispatcher: ...`**

The signal's own dispatch failed rather than a listener, so the listeners after
that point missed this firing. Report it with the trace; it is a fault in Twill.

**`a member could not be greeted and was stepped over: ...`**

The function given to a `Watch` threw for one instance. That instance's bag
was still made and closes as usual, and other instances are greeted normally.

**`a tween failed while moving and was stopped: ...`**

Writing a value threw mid-flight, usually because the target was destroyed or
a property became read only. The tween ends as faulted.

**`a route could not be worked out: ...`**

`PathfindingService` raised while computing a route. The agent fails with
`unreachable`.

**`a route request failed: ...`** or
**`an agent failed while moving and was stopped: ...`**

Your `Move` or `Jump` function threw, or a route request failed in a way the
module did not expect. A moving agent fails with `faulted`.

**`could not post an error report: ...`**

`Error.Install` could not encode or post a report to its webhook. The original
error stays in the output above. Check the webhook address and HTTP access, or
read the reason after the colon if JSON encoding failed; long reports are cut
between characters at 1900 characters.
