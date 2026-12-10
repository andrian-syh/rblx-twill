---
title: Store Roblox values safely
description: Convert Roblox datatypes into DataStore-safe tables and catch table shapes that fail silently
---

Use [`Serialize`](/reference/serialize/) when you save Roblox datatypes such
as `Vector3`, `CFrame`, or `Color3` into player data, or when you want to audit
a profile for table shapes that DataStores drop without an error.

## Before you start

- Read [Store and save player data](/core-guides/player-data/) to see how
  `Data.Get` and `Data.Edit` work.
- Keep the [`Serialize`](/reference/serialize/) reference open for every
  supported datatype and fault name.

:::caution[Twill never encodes player data automatically]
Writing a raw `Vector3` into `Data.Get(player)` passes along by reference and
fails later when the DataStore writes. `Data.Edit` refuses unstorable values
and returns `"unsupported"`. Always encode with `Serialize.Encode` before
writing a Roblox datatype into saved data.
:::

## Steps

1. **Encode Roblox values on write and decode them on read.**

   `Serialize.Encode` converts `Vector3`, `Vector2`, `CFrame`, `Color3`, `UDim`,
   `UDim2`, `BrickColor`, `NumberRange`, and `EnumItem` into plain JSON tables.
   `Serialize.Decode` restores them and leaves ordinary data untouched, so it
   works on mixed tables.

   ```luau
   -- Saving a spawn point the player chose.
   data.Home = Twill.Serialize.Encode(spawnPart.Position)

   -- Reading it back when spawning.
   local home = Twill.Serialize.Decode(data.Home)
   part.Position = home
   ```

   Both functions walk nested tables recursively, so one call covers a whole
   table of fields:

   ```luau
   data.Loadout = Twill.Serialize.Encode({
   	Color = weapon.Color,
   	Offset = weapon.GripOffset,
   	Slot = 3,
   })
   ```

   Keep profiles decoded only at read sites. An `Instance` cannot be encoded;
   save an identifier such as a template name or id instead, then look up the
   instance on load.

2. **Keep arrays contiguous and separate from named keys.**

   `Serialize.FindUnstorable` walks a table and names the first path and fault
   that JSON storage rejects or corrupts:

   | Shape | What happens without the check |
   | --- | --- |
   | Both named and numbered keys in one table | Numbers return as `"1"`, `"2"`, and readers see `nil` |
   | Gaps in a numbering | The gap and everything after it is dropped |
   | A key that is not a string or whole number | The entry vanishes |
   | `NaN` or infinity | The write fails |
   | Text that is not valid UTF-8 | The write fails |
   | A table containing itself | The write fails |

   :::caution[Removing from the middle makes a gap]
   Use `table.remove(list, index)` to delete an array entry. Writing `nil` into
   the middle of an array creates a gap, so the DataStore saves entries before
   the gap and silently drops everything after it.
   :::

   Split mixed tables into separate array and dictionary fields:

   ```luau
   -- Wrong: mixed numeric and string keys corrupt on save.
   -- data.Slots = { [1] = "sword", [2] = "shield", Favourite = "sword" }

   -- Right: separate array and named fields.
   data.Slots = { "sword", "shield" }
   data.Favourite = "sword"
   ```

3. **Run a Studio audit service against live profiles.**

   Add a Studio-only check after `Data` loads a player so any unstorable field
   introduced during playtesting prints a warning with its exact path.

   ```luau title="ServerScriptService/Services/DataAuditService"
   local RunService = game:GetService("RunService")

   local Twill = require("@game/ServerScriptService/Twill")

   local logger = Twill.Log.new("DataAudit")

   local DataAuditService = {}

   function DataAuditService.OnPlayerReady(player, data, bag)
   	if not RunService:IsStudio() then
   		return
   	end

   	Twill.Loop.After(10, function()
   		local where, what = Twill.Serialize.FindUnstorable(data)
   		if where ~= nil then
   			logger:Warn(`{player.Name}: {where} holds {what}`)
   		end
   	end, bag)
   end

   return DataAuditService
   ```

   Compare `where ~= nil` because a root-level offender returns `""`.

4. **Choose `Serialize` for exactness, `Compress` for size.**

   | Module | Use when |
   | --- | --- |
   | [`Serialize`](/reference/serialize/) | A person or system inspects the field, or values must stay exact |
   | [`Compress`](/reference/compress/) | Payload size is the constraint and the field can be opaque |

   `Compress` quantises colours and transforms to save space. See
   [Send large payloads](/guides/large-payloads/) when you hit transport size
   limits.

## Verify it works

1. Run a Studio playtest with `DataAuditService` active and write an encoded
   `Vector3` to `data.Home`:
   `data.Home = Twill.Serialize.Encode(Vector3.new(10, 5, -4))`.
2. Call `Twill.Serialize.FindUnstorable(data)` in the server Command Bar and
   confirm it returns `nil, nil`.
3. Call `Twill.Serialize.Decode(data.Home)` and confirm it returns
   `Vector3.new(10, 5, -4)` with no `[DataAudit]` warnings in Output.
