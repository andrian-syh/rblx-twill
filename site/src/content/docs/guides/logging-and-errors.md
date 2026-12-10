---
title: See what your game is doing
description: Scope your logging, quiet noise in production, and capture unhandled errors safely
---

Use [`Log`](/reference/log/) to tag every log message by system and severity,
and [`Error`](/reference/error/) to record unhandled script failures and forward
them to an external channel on the server.

## Before you start

- Read [Write a service](/core-guides/services/) to see how `Init` and `Start`
  order setup.
- Read [Clean up connections and instances](/core-guides/cleanup-and-lifetimes/)
  for holding handles in `Scope.Framework()`.
- Keep the [`Log`](/reference/log/) and [`Error`](/reference/error/) references
  open for every option and limit.

## Steps

1. **Create one logger per system.**

   Create the logger once at module scope and name the system rather than the
   file path.

   ```luau title="ServerScriptService/Services/ShopService"
   local Twill = require("@game/ServerScriptService/Twill")

   local logger = Twill.Log.new("Shop")

   local ShopService = {}

   function ShopService.Start()
   	logger:Info("ready") --> [Shop] ready
   end

   return ShopService
   ```

2. **Pick the severity level honestly.**

   Levels rank `Debug < Info < Warn < Error`. `Warn` and `Error` inspect up to
   12 stack frames and include the nearest call site outside Twill.

   | Level | Use for |
   | --- | --- |
   | `Debug` | Investigation details; first silenced in live servers |
   | `Info` | Healthy milestones worth recording |
   | `Warn` | Recoverable problems that did not halt the call |
   | `Error` | Failures; reaches the installed handler and Output |

   :::caution[`Error` reports, it never throws]
   Calling `logger:Error(...)` records the failure and runs the line after it
   so error reporting cannot crash your caller. Raise an error with Luau
   `error(...)` as well when execution must stop.
   :::

   ```luau
   logger:Debug("catalogue reloaded", #items)
   logger:Info("ready")
   logger:Warn(`unknown item '{itemId}' requested`)
   logger:Error(`could not reach the catalogue: {reason}`)
   ```

3. **Set the production floor in `Main`.**

   One call to `Log.SetLevel` sets the threshold for every logger on that side,
   including Twill's own modules. Silenced `Debug` lines cost one rank check, so
   leave them in place rather than deleting them before release.

   ```luau title="ServerScriptService/Main"
   local RunService = game:GetService("RunService")

   local Twill = require("@game/ServerScriptService/Twill")

   Twill.Log.SetLevel(if RunService:IsStudio() then "Debug" else "Info")
   ```

4. **Route deliberate errors to a sink in `Init`.**

   `Log.SetErrorHandler` installs a single handler per side. Each `logger:Error`
   spawns the handler on its own thread, so slow or yielding sinks cannot block
   the caller. Installing a second handler replaces the first.

   ```luau
   function ObservabilityService.Init()
   	Twill.Log.SetErrorHandler(function(scope, ...)
   		sendToYourSink(scope, ...)
   	end)
   end
   ```

5. **Capture unhandled script errors with `Error.Install`.**

   `Error.Install` listens to `ScriptContext.Error` and writes two lines per
   unhandled error without re-throwing: the script name and message at `Error`,
   and the stack trace at `Debug`. Register its handle in `Scope.Framework()`.

   ```luau
   function ObservabilityService.Init()
   	local errors = Twill.Error.Install(Twill.Log.new("Unhandled"))
   	Twill.Scope.Framework():Add(errors, "Destroy")
   end
   ```

6. **Forward unhandled server errors to a webhook.**

   :::danger[Keep the webhook URL out of ReplicatedStorage]
   A webhook URL is a credential. Anyone who reads it can flood your channel.
   Load it from a server-only module or `HttpService:GetSecret`, and never store
   it in `ReplicatedStorage`.
   :::

   Pass `{ Webhook = webhookUrl }` as the second argument to `Error.Install`.
   Posting runs on the server only, throttled to one post every 5 seconds with
   bursts dropped rather than queued.

   ```luau
   local errors = Twill.Error.Install(Twill.Log.new("Unhandled"), {
   	Webhook = webhookUrl,
   })
   ```

   Discord refuses direct requests from Roblox game servers, so `Install` warns
   when the URL points at Discord directly; route through a proxy you control.
   Reports past 1900 characters are cut cleanly between UTF-8 characters rather
   than mid-character, and a report that fails JSON encoding is logged via
   `Warn` as a failed post instead of raising a secondary script error.

## Output standards

- Put a scope on every line so Output searches find one system at a time.
- Log `Info` after an action finishes, not before it starts.
- Reserve `Warn` for problems someone would act on; keep noise in `Debug`.
- Keep log calls out of per-frame loops and hot paths.

## Verify it works

1. Start a Studio playtest with `Twill.Log.SetLevel("Debug")` and confirm
   `[Shop] ready` prints in Output.
2. Trigger an unhandled failure in the server Command Bar:
   `task.spawn(function() error("observability probe") end)`.
3. Confirm Output shows `[Unhandled]` with the script path and `observability
   probe` via `warn`, followed by the stack trace from `Debug` via `print`.
4. Switch `Log.SetLevel("Info")` and repeat step 2 to confirm the `[Unhandled]`
   error still appears while the `Debug` stack trace stays hidden.
