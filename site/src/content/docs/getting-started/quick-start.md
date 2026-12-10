---
title: Quick start
description: Boot both sides, save player data, replicate a field, and verify Studio Output
---

In under ten minutes, you will boot both server and client with `Lifecycle`,
save a player's visit count with `Data`, replicate it to the client, and verify
the Roblox Studio Output.

This continues from [Installing Twill](/getting-started/installation/). Remove
the temporary `VerifyInstall` script if you created it in step 3.

## 1. Write the server boot script

Add a `Script` named `Main` in `ServerScriptService`.

```luau title="ServerScriptService/Main"
local Twill = require("@game/ServerScriptService/Twill")

-- Configure the store, default template, and replicated fields before Start.
Twill.Data.Configure({
	Store = "PlayerData",
	Version = 1,
	Template = {
		Coins = 0,
		Visits = 0,
	},
	Replicate = { "Coins", "Visits" },
})

-- Hold joining players until their saved profile loads.
Twill.Lifecycle.SetPlayerGate(Twill.Data.Gate)

-- Boot every direct ModuleScript child in ServerScriptService.Services.
Twill.Lifecycle.Start(script.Parent.Services)
```

Call `Data.Configure` and `Lifecycle.SetPlayerGate` before `Lifecycle.Start`.
`Start` connects `Players.PlayerAdded` and begins admitting players.

## 2. Write a server service

Add a `ModuleScript` named `WelcomeService` inside
`ServerScriptService/Services`.

```luau title="ServerScriptService/Services/WelcomeService"
local Twill = require("@game/ServerScriptService/Twill")

local WelcomeService = {}
local logger = Twill.Log.new("Welcome")

function WelcomeService.OnPlayerReady(player, data, bag)
	-- Mutating `data` marks the session dirty and saves automatically.
	data.Visits += 1
	logger:Info(`{player.Name} has visited {data.Visits} time(s)`)

	-- `bag` closes when the player leaves, disconnecting this listener.
	bag:Connect(player.Chatted, function(message)
		logger:Info(`{player.Name}: {message}`)
	end)
end

return WelcomeService
```

There is no manual save call or `BindToClose` handler to write.
[`Data`](/reference/data/) flushes active sessions on shutdown, and
[`Scope`](/reference/scope/) closes `bag` when the player leaves.

## 3. Boot the client and subscribe

Create a `Folder` named `Client` inside `ReplicatedStorage`, and a `Folder`
named `Controllers` inside `Client`. Add a `ModuleScript` named
`HudController` inside `Controllers`.

```luau title="ReplicatedStorage/Client/Controllers/HudController"
local Twill = require("@game/ReplicatedStorage/Twill")

local HudController = {}

function HudController.Start()
	print("client booted")

	Twill.Replication.Subscribe("Data.Visits", function(visits)
		if visits then
			print(`client sees {visits} visit(s)`)
		end
	end)
end

return HudController
```

Add a `LocalScript` named `Client` inside `StarterPlayerScripts` to boot the
client controllers.

```luau title="StarterPlayerScripts/Client"
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Twill = require("@game/ReplicatedStorage/Twill")

local controllers = ReplicatedStorage:WaitForChild("Client"):WaitForChild("Controllers")
Twill.Lifecycle.Start(controllers)
```

## 4. Run and verify Studio Output

Press **Play**. Expected Roblox Studio Output (server and client lines can
interleave):

```text
[Twill.Lifecycle] booted 1 module
[Twill.Lifecycle] booted 1 module
client booted
[Welcome] Player1 has visited 1 time(s)
client sees 1 visit(s)
```

Stop and press **Play** again. `Visits` increments to `2` on both server and
client because `Data` persisted the profile between runs.

If `Visits` resets to `1`, Studio Output includes this warning:

```text
[Twill.Data] storage cannot be reached from this Studio session (NoAccess); player data lives in memory and is forgotten when the session stops
```

Enable **Studio Access to API Services** under **Game Settings → Security** so
Studio can write to DataStores.

## What you now have

- Versioned player data configured in [`Data`](/reference/data/), with `Visits`
  pushed to the client via [`Replication`](/reference/replication/).
- Deterministic service and controller boot via
  [`Lifecycle`](/reference/lifecycle/).
- Scoped logging via [`Log`](/reference/log/) and automatic connection cleanup
  via [`Scope`](/reference/scope/).

## Next

Continue to [Write a service](/core-guides/services/) and
[Write a controller](/core-guides/controllers/) for multi-module projects.

Explore task [Guides](/guides/ranks-and-permissions/), read the full
[Module reference](/reference/), or check [Weave](/architecture/overview/) for
the recommended project layout.
