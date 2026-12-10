# Twill

Modular infrastructure framework for Roblox Luau with deterministic booting, player data lifecycle, guarded networking, delta replication, and scoped cleanup.

[![Language](https://img.shields.io/badge/language-Luau-00A2FF?style=flat-square)](https://luau.org/)
[![License](https://img.shields.io/badge/license-MIT-10b981?style=flat-square)](LICENSE)
[![Documentation](https://img.shields.io/badge/docs-online-6366f1?style=flat-square)](https://andrian-syh.github.io/rblx-twill/)

Only `Lifecycle` drives initialisation; every other module is a standalone library loaded lazily by name.

- [Documentation](https://andrian-syh.github.io/rblx-twill/)
- [Quick start](https://andrian-syh.github.io/rblx-twill/getting-started/quick-start/)
- [Module reference](https://andrian-syh.github.io/rblx-twill/reference/)
- [Changelog](CHANGELOG.md)

## Requirements

- Roblox Studio (Luau runtime with `@game` require resolution)
- Release archive (`Twill.Framework.-.vX.Y.Z.rbxm`) from [GitHub Releases](https://github.com/andrian-syh/rblx-twill/releases)
- **Studio Access to API Services** enabled in Game Settings for DataStore persistence

Optional toolchain for local documentation development:

- Node.js 22+ and npm (for `site/`)

## Quick start

1. Place the `ReplicatedStorage/Twill` `ModuleScript` in `ReplicatedStorage` and the `ServerScriptService/Twill` `ModuleScript` in `ServerScriptService`.
2. Add a `Script` named `Main` in `ServerScriptService`:

```luau
local Twill = require("@game/ServerScriptService/Twill")

Twill.Data.Configure({
	Store = "PlayerData",
	Version = 1,
	Template = { Coins = 100, Visits = 0 },
})

Twill.Lifecycle.SetPlayerGate(Twill.Data.Gate)
Twill.Lifecycle.Start(script.Parent.Services)
```

3. Add a `ModuleScript` named `WelcomeService` inside `ServerScriptService/Services`:

```luau
local WelcomeService = {}

function WelcomeService.OnPlayerReady(player, data, bag)
	data.Visits += 1
	print(`{player.Name} has visited {data.Visits} time(s)`)
	bag:Connect(player.Chatted, function() end)
end

return WelcomeService
```

4. Press **Play**. Expected Output:

```text
Player1 has visited 1 time(s)
```

Follow the full client and server walkthrough in [Quick start](https://andrian-syh.github.io/rblx-twill/getting-started/quick-start/).

## Modules

| Group | Modules |
| :--- | :--- |
| Core | [`Lifecycle`](https://andrian-syh.github.io/rblx-twill/reference/lifecycle/) · [`Net`](https://andrian-syh.github.io/rblx-twill/reference/net/) · [`Replication`](https://andrian-syh.github.io/rblx-twill/reference/replication/) · [`Data`](https://andrian-syh.github.io/rblx-twill/reference/data/) · [`Store`](https://andrian-syh.github.io/rblx-twill/reference/store/) · [`Scope`](https://andrian-syh.github.io/rblx-twill/reference/scope/) · [`Bag`](https://andrian-syh.github.io/rblx-twill/reference/bag/) · [`Signal`](https://andrian-syh.github.io/rblx-twill/reference/signal/) · [`Log`](https://andrian-syh.github.io/rblx-twill/reference/log/) |
| Utilities | [`Schema`](https://andrian-syh.github.io/rblx-twill/reference/schema/) · [`Limit`](https://andrian-syh.github.io/rblx-twill/reference/limit/) · [`Loop`](https://andrian-syh.github.io/rblx-twill/reference/loop/) · [`Watch`](https://andrian-syh.github.io/rblx-twill/reference/watch/) · [`Format`](https://andrian-syh.github.io/rblx-twill/reference/format/) · [`Serialize`](https://andrian-syh.github.io/rblx-twill/reference/serialize/) · [`Compress`](https://andrian-syh.github.io/rblx-twill/reference/compress/) · [`Tree`](https://andrian-syh.github.io/rblx-twill/reference/tree/) · [`Error`](https://andrian-syh.github.io/rblx-twill/reference/error/) · [`BigNumber`](https://andrian-syh.github.io/rblx-twill/reference/bignumber/) · [`Chance`](https://andrian-syh.github.io/rblx-twill/reference/chance/) · [`Tween`](https://andrian-syh.github.io/rblx-twill/reference/tween/) · [`Async`](https://andrian-syh.github.io/rblx-twill/reference/async/) · [`Pool`](https://andrian-syh.github.io/rblx-twill/reference/pool/) |
| Game systems | [`Navigation`](https://andrian-syh.github.io/rblx-twill/reference/navigation/) · [`Authorization`](https://andrian-syh.github.io/rblx-twill/reference/authorization/) · [`Admin`](https://andrian-syh.github.io/rblx-twill/reference/admin/) · [`Monetization`](https://andrian-syh.github.io/rblx-twill/reference/monetization/) · [`Leaderstats`](https://andrian-syh.github.io/rblx-twill/reference/leaderstats/) · [`Filter`](https://andrian-syh.github.io/rblx-twill/reference/filter/) · [`Random`](https://andrian-syh.github.io/rblx-twill/reference/random/) · [`Token`](https://andrian-syh.github.io/rblx-twill/reference/token/) |
| Cross-server | [`Shared`](https://andrian-syh.github.io/rblx-twill/reference/shared/) · [`Config`](https://andrian-syh.github.io/rblx-twill/reference/config/) · [`Teleport`](https://andrian-syh.github.io/rblx-twill/reference/teleport/) · [`Board`](https://andrian-syh.github.io/rblx-twill/reference/board/) |
| Kits | [`Inventory`](https://andrian-syh.github.io/rblx-twill/kits/inventory/) · [`Wallet`](https://andrian-syh.github.io/rblx-twill/kits/wallet/) · [`Reward`](https://andrian-syh.github.io/rblx-twill/kits/reward/) · [`Trade`](https://andrian-syh.github.io/rblx-twill/kits/trade/) |

Twill omits gameplay systems and reactive UI state bindings by design. Pair it with [Weave](https://andrian-syh.github.io/rblx-twill/architecture/overview/) or your own folder and UI stack.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for documentation checks, local site builds, and pull request rules. Report security vulnerabilities privately following [SECURITY.md](SECURITY.md).

## License

MIT License. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for bundled `Cmdr`, `AptInt`, and `Cryptography` notices.
