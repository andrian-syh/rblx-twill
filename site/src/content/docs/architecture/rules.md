---
title: Rules
description: The twelve Weave rules, each with its reason and how it is checked
---

Every Weave project follows twelve rules with fixed numbers. A withdrawn rule
keeps its number permanently so code reviews stay unambiguous.

| Rule | Summary | Checked by |
| :--- | :--- | :--- |
| R1 | One `Script` and one `LocalScript` | The check |
| R2 | Replicated code never names a server container | The check |
| R3 | `Shared` holds no state and requires no feature | The check, in part |
| R4 | Reach a feature through its entry | The check |
| R5 | Entries never require each other | The check |
| R6 | One owner writes each piece of saved state | Review |
| R7 | A remote carries a request, never a result | `Net.Handle`, in part |
| R8 | State reaches a client one way | Review |
| R9 | `Init` touches own state and never yields | Review |
| R10 | A signal reports, a call commands | Review |
| R11 | Everything created at run time has an owner | Review |
| R12 | The layout is safe for every sync tool | The check |

Run "The check" script from [Check a project](/architecture/check-a-project/).

## Structure

### R1: One Script and one LocalScript

A project has one `Script`, `ServerScriptService/Main`, and one `LocalScript`,
`StarterPlayerScripts/Client`. Every other script is a `ModuleScript`.

**Why.** The engine does not promise script start order. One entry point per
side lets that script control boot order.

**Exceptions.** Scripts under an `Actor`, a `Tool`, or
`ReplicatedFirst/Loading`.

### R2: Replicated code never names a server container

No script in `ReplicatedStorage` contains `ServerScriptService` or
`ServerStorage`. Keep all secrets out of replicated containers.

**Why.** A client can read every replicated script, even if it never runs it. A
drop rate in `ReplicatedStorage` is public to players.

**Do.** Put secrets in `ServerScriptService/Modules/<Feature>` and send the
client only the outcome.

### R3: Shared holds no state and requires no feature

Modules in `Shared` return declarations, definitions, or pure functions. They
keep no mutable state and never require `Client`, `Services`, or `Modules`.

**Why.** Each side loads its own module copy, so mutating state in `Shared`
never syncs across sides. Requiring a feature makes every dependent feature rely
on it.

### R4: Reach a feature through its entry

External code calls a feature's entry in `Services` or `Controllers`. It never
requires anything under `Modules/<AnotherFeature>`.

**Why.** The entry is the public contract. Code under `Modules` can then be
renamed, split, or rewritten without touching other features.

```luau
-- In ShopService. Breaks R4: Modules/Coin belongs to another feature.
local Ledger = require(ServerScriptService.Modules.Coin.Ledger)

-- Follows R4: reach CoinService through its entry.
CoinService = Twill.Lifecycle.Get("CoinService")
```

### R5: Entries never require each other

Never require a sibling entry at module load time. Fetch the other entry inside
`Start`.

**Why.** Two modules that require each other while loading fail to boot. Inside
`Start`, every module has loaded and run `Init`, so mutual calls succeed.

`Lifecycle.Get` takes a string name and returns an untyped value. Annotate the
local variable with `typeof` so type checking stays intact:

```luau
local CoinService: typeof(require(script.Parent.CoinService))

function ShopService.Start()
	CoinService = Twill.Lifecycle.Get("CoinService")
end
```

`typeof` reads the module's type at compile time without running `require`.

## State

### R6: One owner writes each piece of saved state

Each saved field has one writer entry. Other features call functions on that
owner, and `Modules/PlayerData` names the owner of every field.

**Why.** Rules such as "coins never drop below zero" live in one place.

```luau
-- In ShopService. Breaks R6: Coins belongs to CoinService.
data.Coins -= price

-- Follows R6.
if not CoinService.Spend(player, price) then
	return false, "not enough coins"
end
```

Multi-owner changes, such as spending coins and granting an item, must never
yield between steps. Wrap steps that can fail mid-way in
[`Data.Transact`](/reference/data/).

### R7: A remote carries a request, never a result

A remote names what the player wants. Before acting, the handler validates type,
range, player permission, and call rate.

**Why.** A client can send any argument at any rate without your controller.

| Check | Where |
| :--- | :--- |
| Type | Remote declaration, with the narrowest `Net.Types` |
| Rate | `Rate` on `Net.Handle` |
| Range and length | `Schema` on `Net.Handle` |
| Ownership and game state | `Validate`, or the first lines of the handler |

`Net.Handle` enforces a rate limit on every remote and rejects handlers that
reply without a `Reject`.

**Do.** Declare `BuyItem(itemId)`; never declare `SetCoins(amount)`.

### R8: State reaches a client one way

Values shown on a client arrive from the server via
[`Replication`](/reference/replication/). The server never calls a client and
waits for an answer.

**Why.** Replicated values are diffed, batched, and push-only. A server waiting
on a client stalls for as long as that client chooses.

## Behaviour

### R9: Init touches own state and never yields

`Init` sets up only the module's own tables. Put connections, loops, remotes,
and cross-entry calls in `Start`.

**Why.** `Init` runs sequentially across all entries. Yielding holds up later
entries, and calling another entry hits an uninitialised module.

### R10: A signal reports, a call commands

Signals announce events such as `RoundEnded` or `ItemSold`. Direct function
calls on an entry ask another feature to act.

**Why.** Reading the caller reveals every function call. A listener hides behind
whoever connected to the signal.

### R11: Everything created at run time has an owner

Put every runtime connection, loop, and instance into a bag that closes at the
end of its lifetime.

| Lifetime | Bag |
| :--- | :--- |
| A player's session | Third argument of `OnPlayerReady` |
| A character | `Scope.Character` or `Scope.Alive` |
| A tagged instance | Second argument of the `Watch.Tagged` callback |
| The whole server or client | `Scope.Framework()` |

**Why.** An unowned connection outlives its target and leaks memory.

## Layout

### R12: The layout is safe for every sync tool

Keep every script in a form that Rojo, Argon, Azul, and Script Sync handle the
same way:

- A script has no children.
- No script is named `init`.
- Script names use only letters, digits, and `_`.
- No two siblings differ by letter case alone.
- Scripts carry no tags and no attributes.
- Every script sits in a `Folder` or directly in a service.
- Boot folders hold `ModuleScript` instances only.

**Why.** Sync tools diverge on scripts with children, tagged scripts, and
non-standard names. Every tool serialises a `ModuleScript` in a `Folder` the
same way.

The two `Twill` modules contain child scripts. Install them from a release and
leave them outside synced directories.
