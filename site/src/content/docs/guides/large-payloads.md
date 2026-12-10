---
title: Send large payloads
description: Fit a big value through MessagingService, MemoryStore, or a DataStore without risking silent truncation
---

Use [`Compress`](/reference/compress/) when a table approaches Roblox transport
ceilings across `MessagingService`, `MemoryStore`, `DataStore`, attributes, or
remotes. `Compress.Encode` shrinks payloads into JSON-safe text and prefixes a
byte-length header so `Compress.Decode` rejects truncated messages instead of
reading partial tables.

## Before you start

- Read [Platform limits](/reference/platform-limits/) for the current DataStore,
  MessagingService, and MemoryStore size rules.
- Read [Store Roblox values safely](/guides/storing-roblox-values/) if your
  data needs exact, human-readable storage.
- Keep the [`Compress`](/reference/compress/) reference open for all lossy
  conversions and nesting limits.

:::caution[Compress is lossy by design]
`Compress` trades exact precision and DataStore readability for size. Colours
drop to 8 bits per channel, `CFrame` rotations use 32-bit floats, `DateTime`
rounds to whole seconds, `Instance` values turn into paths, and functions,
threads, buffers, and cyclic branches become `nil`. Use `Serialize` where exact
values matter.
:::

## Steps

1. **Encode the payload to JSON-safe text.**

   `Compress.Encode` supports Roblox datatypes natively, so you do not need
   `Serialize.Encode` first. It computes both plain JSON (when storable) and a
   packed form, returning whichever is shorter, so small values never grow.

   ```luau
   local Twill = require("@game/ServerScriptService/Twill")

   local packed = Twill.Compress.Encode(bigTable)
   ```

2. **Publish or store the packed text within transport limits.**

   Compression buys headroom, not an unlimited ceiling. A `Shared.Publish`
   message still refuses payloads over 1 KB, and DataStore or MemoryStore size
   limits still apply.

   :::danger[Never use MessagingService to write player data]
   `Shared.Publish` and `MessagingService` deliver on a best-effort basis with
   no session lock. Writing player data across servers over messages races with
   the owning server and loses progress. Use
   [`Data.Edit`](/reference/data/#remote-edits-and-replication) for cross-server player
   writes instead.
   :::

   ```luau
   -- Refuses messages past the 1 KB ceiling before calling MessagingService.
   Twill.Shared.Publish("WorldEvent", packed)
   ```

3. **Decode on the receiving side and guard against `nil`.**

   `Compress.Decode` never throws. It returns `nil` if the payload was cut
   short, altered in its length header, or was not valid packed or JSON text.

   ```luau
   local logger = Twill.Log.new("WorldEvent")

   local value = Twill.Compress.Decode(packed)
   if value == nil then
   	logger:Warn("payload could not be read")
   	return
   end
   ```

4. **Pick between `Serialize` and `Compress` per field.**

   | Module | Keeps values | Output shape | Use when |
   | --- | --- | --- | --- |
   | [`Serialize`](/reference/serialize/) | Exact | Readable JSON tables | People or other systems inspect the data |
   | [`Compress`](/reference/compress/) | Lossy | Compact opaque text | Transport size is the main constraint |

## Verify it works

Run a quick round-trip and truncation check in Studio's server Command Bar:

1. Encode a repetitive table and verify `Compress.Decode` restores it:

   ```luau
   local Twill = require("@game/ServerScriptService/Twill")
   local sample = table.create(200, { Item = "Potion", Count = 5 })
   local packed = Twill.Compress.Encode(sample)
   local restored = Twill.Compress.Decode(packed)
   print(#packed, restored and #restored)
   ```

2. Pass a truncated copy to `Compress.Decode` and confirm it prints `nil`
   instead of a shorter array:

   ```luau
   print(Twill.Compress.Decode(string.sub(packed, 1, #packed - 4)))
   ```
