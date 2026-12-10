---
title: Module reference
description: Every module Twill ships, what it is for, and which side of the game it runs on.
---

Twill installs as two ModuleScripts, both named `Twill`. Both are required.

| Module | Contents |
| --- | --- |
| `ReplicatedStorage.Twill` | The modules a client is allowed to see, the client half of each kit, and the root table. |
| `ServerScriptService.Twill` | The server half, and the server half of each kit. Never replicated. |

The root table resolves modules lazily, so a single require reaches everything:

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Log          -- shared
Twill.Data         -- server only
Twill.Kits.Trade   -- a kit, its server half on the server
```

Requiring a module directly works too, and is the better choice inside a client
module that must not wait. See [Admin](/reference/admin/) for the one case where
it is required rather than preferred.

The root table also carries `Twill.Version` to confirm an install answered at
all.

## Core

Foundational boot, communication, persistence, and lifetime modules.

| Module | Side | What it does |
| --- | --- | --- |
| [Lifecycle](/reference/lifecycle/) | Shared | Service discovery, boot order, and the player pipeline. |
| [Net](/reference/net/) | Both halves | Declaring remotes, and serving them with metering and validation. |
| [Replication](/reference/replication/) | Both halves | Publishing server state and reading it on the client. |
| [Data](/reference/data/) | Server | Player data, with versioning, migrations, and branches. |
| [Store](/reference/store/) | Server | The key held by one server at a time, under `Data`. |
| [Scope](/reference/scope/) | Shared | Cleanup bags tied to a player, a character, or a life. |
| [Bag](/reference/bag/) | Shared | The cleanup container those bags are, and how it closes. |
| [Signal](/reference/signal/) | Shared | Events of your own, where every listener runs. |
| [Log](/reference/log/) | Shared | Scoped, level-filtered logging. |

## Utilities

Standalone building blocks for validation, timing, math, and pooling.

| Module | Side | What it does |
| --- | --- | --- |
| [Schema](/reference/schema/) | Shared | Declarative validation for values you did not write. |
| [Limit](/reference/limit/) | Shared | Token buckets, per-player allowances, and log throttling. |
| [Loop](/reference/loop/) | Shared | Repeating work, delays, and spreading a list across frames. |
| [Watch](/reference/watch/) | Shared | Following a set of instances as it changes. |
| [Format](/reference/format/) | Shared | Numbers and durations turned into readable text. |
| [Serialize](/reference/serialize/) | Shared | Roblox values in a shape a DataStore accepts. |
| [Compress](/reference/compress/) | Shared | Large values made small and safe to send as text. |
| [Tree](/reference/tree/) | Shared | Instances described as data and built in one pass. |
| [Error](/reference/error/) | Shared | One listener for every unhandled script error. |
| [BigNumber](/reference/bignumber/) | Shared | Exact whole numbers with no ceiling. |
| [Chance](/reference/chance/) | Shared | Weighted draws, and the odds behind them. |
| [Tween](/reference/tween/) | Shared | Values moved over time, every one of them on a single loop. |
| [Async](/reference/async/) | Shared | Yielding work with a deadline, run together, or tried again. |
| [Pool](/reference/pool/) | Shared | Parts and models reused rather than cloned and destroyed. |

## Game systems

Higher-level systems for world navigation, permissions, commerce, and security.

| Module | Side | What it does |
| --- | --- | --- |
| [Navigation](/reference/navigation/) | Shared | Agents that walk somewhere, and one loop driving all of them. |
| [Authorization](/reference/authorization/) | Both halves | Ranks, and the questions that depend on them. |
| [Admin](/reference/admin/) | Both halves | An in-game command console built on Cmdr, with nine commands of its own. |
| [Monetization](/reference/monetization/) | Server | Developer products and passes, granted once. |
| [Leaderstats](/reference/leaderstats/) | Server | The Roblox player list, filled from replicated state. |
| [Filter](/reference/filter/) | Server | Player-written text made safe to show. |
| [Random](/reference/random/) | Server | Unpredictable draws, and rolls a player can audit. |
| [Token](/reference/token/) | Server | Signed text that proves nobody edited it. |

## Cross-server

Modules for messaging, live configs, teleports, and leaderboards across servers.

| Module | Side | What it does |
| --- | --- | --- |
| [Shared](/reference/shared/) | Server | Cross-server messages and memory store maps, within one budget. |
| [Config](/reference/config/) | Server | Live experience configs, with a default for every key. |
| [Teleport](/reference/teleport/) | Server | Players sent between servers, with carried data kept off the client. |
| [Board](/reference/board/) | Server | A leaderboard read from a cache and written in batches. |

## Kits

A kit covers one kind of game feature rather than every game. Kits ship inside
Twill and load only when named, as `Twill.Kits.<Name>`: the server half on the
server, the client half on a client.

| Module | Side | What it does |
| --- | --- | --- |
| [Inventory](/kits/inventory/) | Both halves | Items a player holds, in named containers, changed whole or not at all. |
| [Wallet](/kits/wallet/) | Both halves | Currencies a player holds, which never go below zero or past their ceiling. |
| [Reward](/kits/reward/) | Both halves | Daily claims, streaks and time away, each kept in the same write as its reward. |
| [Trade](/kits/trade/) | Both halves | Trades between two players on one server that cannot duplicate or lose an item. |

## Modules with two halves

Four modules span both sides under one name. `Net`, `Replication`,
`Authorization`, and `Admin` each have a server half that is not replicated, and
their pages mark every member that only exists there.

## Reading the badges

Every member on every page carries the sides it exists on.

| Badge | Meaning |
| --- | --- |
| `[Server]` \| `[Client]` | Available on both. |
| `[Server]` | Calling it from a client fails. |
| `[Client]` | The receiving half of a module whose publisher is server-side. |

## Reading the signatures

Signatures are written as Luau type annotations, taken from the source.

```luau
function Limit.PerPlayer(rate: number, burst: number?): Allowance
```

A trailing `?` means the argument may be omitted or the return may be `nil`.
`self` appears in a signature only where the member is called with a colon.

Generic parameters such as `<T>` mean the module hands back whatever type you
put in. Nothing is checked at runtime by the generic itself.
