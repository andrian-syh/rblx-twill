---
title: Filter player-written text
description: Make anything one player typed safe to show another, and fail correctly when the filter is down
---

Any text that one player writes and another player reads must pass through
Roblox's text filter before display. Showing unfiltered player input risks
moderation action against your experience. Use [`Filter`](/reference/filter/)
to filter text once on submission and fail closed when the filter service is
unavailable.

Applies to every custom text surface: pet names, guild names, signs, custom
announcements, and trade notes. Roblox's default chat filters itself; custom UI
does not.

Prerequisites: [`Net`](/reference/net/) for receiving input and
[`Data`](/reference/data/) if you store the filtered text.

## Filter on submit

Filter text once when the player submits it, store the filtered string, and
display that stored value. Avoid filtering again on every draw.

```luau title="ServerScriptService/Services/PetNameService"
local Twill = require("@game/ServerScriptService/Twill")

Twill.Net.Handle(Remotes.RenamePet, function(player, petId, name)
	-- Filtering yields; assume server state may change while it runs.
	local shown = Twill.Filter.ForBroadcast(name, player.UserId)

	if not shown then
		return false, "could not check that name, try again"
	end

	-- Read Data after the yield in case the player left mid-request.
	local data = Twill.Data.Get(player)
	if not data then
		return false, "not ready"
	end

	-- Store the filtered string, never the raw input.
	data.Pets[petId].Name = shown

	return true, shown
end, {
	Rate = 0.5,
	Schema = { { "string", 1, 40 }, { "string", 1, 20 } },
	Reject = function()
		return false, "slow down"
	end,
})
```

## Handle failure correctly

Every function in `Filter` returns `nil` (or `false` for `IsClean`) when the
filter cannot be reached. It never returns the unfiltered string.

:::danger[Never fall back to raw input]
Writing `ForBroadcast(text, userId) or text` turns a Roblox filter outage into
an unfiltered broadcast. Always reject the submission when `shown` is `nil`.
:::

```luau title="Fail closed on nil"
local Twill = require("@game/ServerScriptService/Twill")

local shown = Twill.Filter.ForBroadcast(text, userId)
if not shown then
	return false, "try again in a moment"
end
```

## Broadcast or per-user

| Function | Result | Cost |
| --- | --- | --- |
| `ForBroadcast` | One string safe for everybody. | One call. |
| `ForUser` | Tailored to a single recipient. | One call per recipient. |

Use `ForBroadcast` for shared labels such as pet names and signs. Use
`ForUser` only for one-to-one messages, and avoid calling it in a loop over all
players on the server.

## Refuse rather than mangle

For names or titles, rejecting moderated text is cleaner than saving `#####`.
`IsClean` returns `true` only when `ForBroadcast` returns the input unchanged,
and returns `false` if the filter call fails.

```luau
local Twill = require("@game/ServerScriptService/Twill")

if not Twill.Filter.IsClean(name, player.UserId) then
	return false, "pick a different name"
end
```

## Budget

Roblox rate-limits text filtering per user and per server. `Filter` adds no
separate limit, so filter once on submission, save the result, and reuse it.

## Verify it works

1. Publish to a private test place or run Team Test (Roblox's text filter is not
   active in offline Studio Play Solo).
2. Submit a clean name and confirm `RenamePet` returns `true` and stores the
   filtered string in `data.Pets[petId].Name`.
3. Submit an empty string and confirm `ForBroadcast` returns `""`, and test
   `IsClean` with a blocked phrase to confirm it returns `false` and rejects the
   change.
