---
title: Troubleshooting
description: Every message Twill writes, paired with what caused it and how to resolve it
---

This directory indexes every message and symptom Twill reports. Each message is
quoted verbatim below as it appears in the Output, so searching for a line from
your logs lands directly on its cause and fix.

A bold entry is either a verbatim log message or a plain symptom description,
followed by its cause and resolution.

## How to use this directory

- **Have a message?** Search within the matching domain page for its text. Every
  quote is verbatim, so a partial phrase finds it.
- **Have a symptom but no message?** Open the domain page for your system and
  scan the headings; symptom entries sit alongside the log messages.
- **Have neither?** Start at [When nothing here matches](#when-nothing-here-matches).

| Area | Page | Covers |
| :--- | :--- | :--- |
| [Installation and requires](/reference/troubleshooting/core-and-boot/#installation-and-requires) | [Core and boot](/reference/troubleshooting/core-and-boot/) | Missing folders, server-only modules, silent no-ops |
| [Boot and Lifecycle](/reference/troubleshooting/core-and-boot/#boot-and-lifecycle) | [Core and boot](/reference/troubleshooting/core-and-boot/) | Service discovery, `Init` and `Start`, critical failures |
| [Core modules](/reference/troubleshooting/core-and-boot/#core-modules) | [Core and boot](/reference/troubleshooting/core-and-boot/) | Callbacks failing inside `Bag`, `Signal`, `Watch`, `Tween`, `Navigation`, `Error` |
| [Player data](/reference/troubleshooting/data-and-storage/#player-data) | [Data and storage](/reference/troubleshooting/data-and-storage/) | Sessions, saving, offline edits, migrations |
| [Storage](/reference/troubleshooting/data-and-storage/#storage) | [Data and storage](/reference/troubleshooting/data-and-storage/) | What `Store` reports about keys and DataStore |
| [Cross-server and configs](/reference/troubleshooting/data-and-storage/#cross-server-and-configs) | [Data and storage](/reference/troubleshooting/data-and-storage/) | Messaging, memory stores, teleports, boards, configs |
| [Studio and tooling](/reference/troubleshooting/data-and-storage/#studio-and-tooling) | [Data and storage](/reference/troubleshooting/data-and-storage/) | The Edit VM, API services, testing purchases |
| [Networking](/reference/troubleshooting/networking-and-replication/#networking) | [Networking and replication](/reference/troubleshooting/networking-and-replication/) | Declarations, handlers, rates, ranks, decoding |
| [Replication](/reference/troubleshooting/networking-and-replication/#replication) | [Networking and replication](/reference/troubleshooting/networking-and-replication/) | Subscriptions, patches, paths, published state |
| [Permissions](/reference/troubleshooting/systems-and-kits/#permissions) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Ranks, resolvers, group lookups |
| [Admin console](/reference/troubleshooting/systems-and-kits/#admin-console) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Cmdr, the command gate, built-in commands |
| [Monetization](/reference/troubleshooting/systems-and-kits/#monetization) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Products, passes, receipts |
| [Leaderstats](/reference/troubleshooting/systems-and-kits/#leaderstats) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Bindings, value objects, sorting |
| [Filtering](/reference/troubleshooting/systems-and-kits/#filtering) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Text filtering and its failure mode |
| [Trade kit](/reference/troubleshooting/systems-and-kits/#trade-kit) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Configuration, kinds, settling a trade |
| [Inventory and Wallet kits](/reference/troubleshooting/systems-and-kits/#inventory-and-wallet-kits) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Configuration, containers, currencies, transactions |
| [Reward kit](/reference/troubleshooting/systems-and-kits/#reward-kit) | [Systems and kits](/reference/troubleshooting/systems-and-kits/) | Claims, streaks, time away |

## Reading Twill's output

Every line carries the scope that wrote it, and anything at warning level or
above also names the nearest line outside Twill.

```text
[Twill.Data] (from MyGame.Services.Shop:42) main.Home for 123 holds Vector3; run it through Twill.Serialize.Encode first
 ^ who wrote it   ^ who caused it
```

That second part is usually enough to skip opening a stack trace at all. When it
is absent, the call came from inside the framework or through too many layers of
native code to attribute honestly.

The default level is `Info`, so `Debug` lines are hidden. Raise it and the
framework says more, including full error traces from
[`Error.Install`](/reference/error/).

```luau
Twill.Log.SetLevel("Debug")
```

## When nothing here matches

1. Raise the level with `Twill.Log.SetLevel("Debug")` and reproduce.
2. Install [`Error.Install`](/reference/error/) so failures nobody handled leave a
   record with their trace.
3. Read the call-site in the warning. It names the line outside Twill that
   caused it, which is usually the one to change.
