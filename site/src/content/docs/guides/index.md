---
title: Guides
description: Choose the right guide for building Twill services, player data, networking, and game features.
---

Each guide walks through one task from setup to verification. If you have not
booted a Twill project yet, complete
[Installing Twill](/getting-started/installation/)
and the
[Quick start](/getting-started/quick-start/)
first.

For module API tables, see the
[Module reference](/reference/).
For design rationale behind networking, sessions, and project layout, see
[Explanation](/explanation/architecture/).

## Core workflow

Start here when setting up a server, client, save system, or network layer.

| Task | Guide | Modules |
| :--- | :--- | :--- |
| Boot server modules and handle player join order | [Write a service](/core-guides/services/) | `Lifecycle` |
| Boot client modules, read state, and call the server | [Write a controller](/core-guides/controllers/) | `Lifecycle`, `Replication`, `Net` |
| Save profiles, migrate schemas, and edit offline data | [Store and save player data](/core-guides/player-data/) | `Data`, `Store` |
| Declare remotes, meter calls, and validate arguments | [Define and serve remotes](/core-guides/networking/) | `Net`, `Schema` |
| Push shared or per-player state deltas to clients | [Replicate state to clients](/core-guides/replicating-state/) | `Replication` |
| Tie connections, instances, and tasks to lifetimes | [Clean up connections and instances](/core-guides/cleanup-and-lifetimes/) | `Scope`, `Bag` |

## Feature recipes

Focused recipes grouped by problem area.

### Security

| Task | Guide | Modules |
| :--- | :--- | :--- |
| Define rank levels, enforce on server, and read on client | [Gate actions by rank](/guides/ranks-and-permissions/) | `Authorization`, `Net` |
| Open Cmdr behind a rank gate and add custom commands | [Add an admin console](/guides/admin-console/) | `Admin`, `Data` |
| Filter player-typed text and handle filter outages | [Filter player-written text](/guides/filtering-text/) | `Filter`, `Net` |

### Economy

| Task | Guide | Modules |
| :--- | :--- | :--- |
| Grant developer products once and cache game passes | [Sell products and passes](/guides/monetization/) | `Monetization`, `Data` |
| Sign redeemable promo codes and track redemptions | [Issue redeemable codes](/guides/redeemable-codes/) | `Token`, `Data` |
| Store currencies past `2^53` and format leaderboards | [Count past the number limit](/guides/unbounded-currency/) | `BigNumber`, `Board` |
| Commit to random draws players can verify afterwards | [Run a draw a player can audit](/guides/provably-fair-draws/) | `Random`, `Chance`, `Token` |

### Presentation

| Task | Guide | Modules |
| :--- | :--- | :--- |
| Build UI trees from tables and bind replicated state | [Build interfaces from data](/guides/building-interfaces/) | `Tree`, `Replication`, `Format` |
| Populate the Roblox player list from replicated state | [Show stats in the player list](/guides/leaderstats/) | `Leaderstats`, `Replication` |

### World

| Task | Guide | Modules |
| :--- | :--- | :--- |
| Attach per-instance lifecycle bags by CollectionService tag | [Bind behaviour to tagged instances](/guides/tagged-instances/) | `Watch`, `Scope` |
| Move single NPCs, chase targets, and budget crowds | [Walk NPCs around the world](/guides/npc-navigation/) | `Navigation`, `Loop` |

### Reliability

| Task | Guide | Modules |
| :--- | :--- | :--- |
| Encode `Vector3` or `CFrame` values and catch bad keys | [Store Roblox values safely](/guides/storing-roblox-values/) | `Serialize`, `Compress` |
| Fit large payloads within Roblox store and message limits | [Send large payloads](/guides/large-payloads/) | `Compress`, `Shared`, `Data` |
| Run intervals, delays, and staggered loops without spikes | [Spread work across frames](/guides/frame-budget/) | `Loop`, `Scope` |
| Scope logs by system, quiet production, and catch errors | [See what your game is doing](/guides/logging-and-errors/) | `Log`, `Error` |
| Measure live bandwidth and verify cross-place teleports | [Check what Studio cannot](/guides/live-server-checks/) | `Net`, `Teleport`, `Token` |
