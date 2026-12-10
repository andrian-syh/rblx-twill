---
title: Check what Studio cannot
description: Measure network traffic and prove teleports on a live published server
---

Verify network bandwidth and cross-place teleports on a published experience
with real players before any release that changes remotes, replication, or
teleports. Studio playtests report zero network traffic and fail every teleport
send, so neither can be tested locally.

## Before you start

- Publish the place and join it from the Roblox app rather than from Studio.
- Set up the [admin console](/guides/admin-console/) with the `twill` command
  at a rank you hold.
- For teleports, publish two places in the same experience with Twill
  installed and [`Token`](/reference/token/) configured with the same secret in
  each place.

## Measure network traffic

Twill counts every message, call, and byte on each side, plus every refusal by
reason. The [count](/reference/net/#measuring-traffic) starts when the server
boots.

1. Start a live server with as many players as the test scenario requires.
2. Wait until joins settle, then run `twill traffic` and record the time and
   byte totals.
3. Play through the target window, such as a full round or crowded combat.
4. Run `twill traffic` again and calculate the rate:
   `(bytes after - bytes before) * 8 / 1000 / seconds between` gives kbps.

To measure a window from code instead of the console, call `Net.ResetStats()`
at the start and `Net.GetStats()` at the end. `Seconds` in the returned table
gives the window duration.

:::caution[`Net.ResetStats()` resets server-wide counters]
Calling `Net.ResetStats()` clears traffic counters for the whole running
server. Use two snapshots with `twill traffic` instead when another admin or
profiler is reading live totals.
:::

### Read the traffic report

- **Sent** on the server is the sum across every player; divide by the player
  count to find each client's download rate.
- **Busiest remotes** show which remote carries the highest share of bytes and
  needs batching, throttling, or fewer sends.
- **`Rate` or `Budget` refusals** during normal play mean a limit is tighter
  than gameplay needs or a client sends too often.
- **`Schema` or `Validate` refusals** from normal players point to a mismatch
  between your own client and server code.
- **`Unknown` or `Malformed` refusals** indicate an outdated client or
  tampering.

Twill counts the payload it builds before Roblox adds engine packet framing, so
actual wire traffic is slightly higher than the reported byte count.

## Prove a teleport

Test single-player data delivery, single-use claiming, reserved servers,
parties, and forged-ticket rejection across both published places.

1. Connect [`Teleport.OnFailed`](/reference/teleport/) on the sending place to
   log any platform refusal:

   ```luau
   local Twill = require("@game/ServerScriptService/Twill")

   Twill.Teleport.OnFailed:Connect(function(player, result, message)
   	Twill.Log.new("TeleportProbe"):Warn(
   		`{player.Name} failed ({result.Name}): {message}`
   	)
   end)
   ```

2. Send one player with probe data from the sending place:

   ```luau
   local Teleport = require("@game/ServerScriptService/Twill").Teleport

   local sent, detail = Teleport.Send(DESTINATION_PLACE, { player }, {
   	Data = { Probe = os.time() },
   })

   print("sent", sent, detail)
   ```

3. Receive and verify single-use claiming on the destination place:

   ```luau
   local Teleport = require("@game/ServerScriptService/Twill").Teleport

   local data, reason = Teleport.Receive(player)
   print("received", data and data.Probe, reason, game.JobId)

   local again, secondReason = Teleport.Receive(player)
   print("second", again, secondReason)
   ```

4. Run through the full check matrix before restoring configuration.

   :::caution[Restore the shared Token secret after the forged test]
   Testing a mismatched `Token` secret proves forged tickets fail, and leaving
   that mismatch deployed breaks real teleports between places. Restore the
   shared secret immediately after checking `"forged"`.
   :::

   | Check | Expected outcome |
   | --- | --- |
   | One player with data | `sent` is `true`; destination prints matching `Probe` and `nil` reason |
   | Data taken once | Second `Receive` prints `nil` and `"taken"` |
   | Reserved group | Sending two or more players with `Reserve = true` prints the same `JobId` |
   | Parties | Sending one party member with `Party = true` brings the whole party |
   | Mismatched secret | Different `Token` secret on destination makes `Receive` return `"forged"` |
   | Turned away by engine | Platform refusal fires `Teleport.OnFailed` with player, result, and message |

## Expected outcome and release log

A release check passes when normal play produces zero `Schema` or `Validate`
refusals, client download and upload rates stay within target budgets, and all
six teleport checks match the table above. Record the date, player count, kbps
both ways, busiest remotes, and teleport pass status alongside the release so
future builds have a baseline to compare against.
