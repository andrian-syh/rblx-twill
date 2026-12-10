---
title: Filter
description: Text a player wrote, made safe to show another player
---

```luau
local Filter = require("@game/ServerScriptService/Twill/Filter")
local shown = Filter.ForBroadcast(message, player.UserId)
if not shown then
	return false, "that could not be checked, try again"
end
```

**Server only.** Requiring this from a client fails at the require.

For where this fits in a submission flow, see
[Filter player-written text](/guides/filtering-text/).

## When you must use it

Any text one player wrote that another player sees must pass Roblox's text
filter. Showing unfiltered user text violates platform policy.

Filter every custom surface: pet names, guild names, signs, and text box
submissions. Default chat is already filtered; custom UI is not.

## Failing closed

When the filter cannot be reached, every function here returns `nil`, never the
raw input. Failures log at `Warn` under `Twill.Filter` with the author's user
id.

Handle `nil` explicitly and never fall back to the original text:

```luau title="Do this"
local shown = Filter.ForBroadcast(text, userId)
if not shown then
	return refuse("try again in a moment")
end
```

```luau title="Not this"
local shown = Filter.ForBroadcast(text, userId) or text
```

## Filter on submit, not on draw

Roblox rate-limits text filtering per user and charges web quota. This module
adds no limit of its own.

Filter once when text is submitted, store the filtered string, and display the
stored string rather than re-filtering when UI redraws.

## API

### `Filter.ForBroadcast`

`[Server]`

Filters text once and returns a string safe to show any player.

```luau
function Filter.ForBroadcast(text: string, fromUserId: number): string?
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `text` | `string` | Text to check. Empty text returns `""` without a call. |
| `fromUserId` | `number` | User id of the author. |

**Returns**

`string?` - The filtered text, or `nil` when filtering failed. Yields.

Throws when given anything other than a string and a user id. One call covers
all viewers.

### `Filter.ForUser`

`[Server]`

Filters text and returns the string safe for one specific reader.

```luau
function Filter.ForUser(text: string, fromUserId: number, toUserId: number): string?
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `text` | `string` | Text to check. Empty text returns `""` without a call. |
| `fromUserId` | `number` | User id of the author. |
| `toUserId` | `number` | User id of the viewer. |

**Returns**

`string?` - The filtered text for that viewer, or `nil` on failure. Yields.

Throws when given anything other than a string and two user ids. Results depend
on the viewer's account settings and cost one call per viewer, so prefer
`ForBroadcast` unless per-viewer filtering is needed.

### `Filter.IsClean`

`[Server]`

Reports whether text passed broadcast filtering unchanged.

```luau
function Filter.IsClean(text: string, fromUserId: number): boolean
```

**Returns**

`boolean` - `true` only when nothing was changed. Yields.

Use `IsClean` to reject unacceptable names instead of storing hashed text.
Because it compares `ForBroadcast` against the input, a failed check returns
`false`, and empty text returns `true`.
