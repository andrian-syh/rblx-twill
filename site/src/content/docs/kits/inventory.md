---
title: Inventory
description: Items a player holds, in named containers, changed whole or not at all
---

```luau
local Inventory = require("@game/ServerScriptService/Twill").Kits.Inventory

Inventory.Configure({ Items = { Wood = {}, Sword = { Unique = true } } })
local added, reason = Inventory.Add(player, "Wood", 5)
```

Inventory ships inside Twill and loads only when required. It requires
[`Data`](/reference/data/) configured and keeps each player's holdings in their
saved data.

## Items and containers

| Half | Holds |
| :--- | :--- |
| `ReplicatedStorage.Twill.Kits.Inventory` | Client reads of its own holdings. |
| `ServerScriptService.Twill.Kits.Inventory` | All mutations, with `Holdings` inside it. |

The kit declares no remotes. A client asks through a remote of your own, and
your server handler decides before calling the kit.

The catalogue defines what exists, separate from what a player holds.

| Sort of item | Held as | Addressed by |
| :--- | :--- | :--- |
| Counted | One count per item, such as 40 `Wood`. | The item's name. |
| One of a kind (`Unique = true`) | One entry each, with its own id and data. | The id the kit gave it. |

A container is a named slot group such as `Bag`, `Bank`, or `Equipped`. Each has
its own capacity and filter, and equipping moves an item into the worn container
so an item stays in one place at a time.

```luau
Inventory.Configure({
	Items = {
		Wood = {},
		Token = { Limit = 3 },
		Sword = { Unique = true, Tradeable = false },
	},
	Containers = {
		Bag = { Capacity = 40 },
		Equipped = {
			Capacity = 1,
			Accepts = function(id)
				return id == "Sword"
			end,
		},
	},
	Default = "Bag",
})
```

A container's capacity counts entries: one for each counted item regardless of
count, and one for each one-of-a-kind item.

## Changes are whole or refused

Every change checks itself against live data before writing. A change that
cannot finish in full returns `false` and a reason, leaving data untouched.

| Asked for | Result |
| :--- | :--- |
| Removing more than is held | Refused. Nothing is removed. |
| Adding past a container's capacity | Refused. Nothing is added. |
| Adding past an item's `Limit` | Refused. The limit counts every container. |
| An amount that is zero, negative, fractional, or not a number | Refused. |
| An item the catalogue does not name | Refused. |
| A container that does not take the item | Refused. |

No call yields. Run paired changes, such as taking materials and granting a
crafted item, inside [`Data.Transact`](/reference/data/#datatransact):

```luau
local crafted, reason = Data.Transact(player, function()
	assert(Inventory.Remove(player, "Wood", 5))
	assert(Inventory.Add(player, "Sword"))
end)
```

## Saved data and trading

Holdings live under `Inventory` in the player's data:

```luau
data.Inventory = {
	Bag = {
		Stacks = { Wood = 40 },
		Items = { ["9f2c..."] = { Id = "Sword", Data = { Level = 3 } } },
	},
}
```

List `Inventory` under `Replicate` to send holdings to the player's client, and
pass `Inventory.Check` as `Validate`:

```luau
Data.Configure({
	Store = "PlayerData",
	Template = { Inventory = {} },
	Replicate = { "Inventory" },
	Validate = Inventory.Check,
})
```

An item removed from the catalogue stays in saved data untouched; it cannot be
added or moved, though a one-of-a-kind item can still be removed by id. Lowering
a capacity removes nothing and blocks further additions until the count drops
below capacity.

`Inventory.Stacks` and `Inventory.Uniques` describe a container to the
[Trade kit](/kits/trade/). Trades made through them honour capacity, `Limit`,
and `Tradeable`, and one-of-a-kind items keep their id and data.

```luau
Trade.Configure({
	Kinds = {
		Goods = Inventory.Stacks("Bag"),
		Gear = Inventory.Uniques("Bag"),
	},
})
```

## The client

```luau
local Inventory = require("@game/ReplicatedStorage/Twill").Kits.Inventory

Inventory.Observe(function(contents)
	render(contents)
end, bag, "Bag")
```

The client half reads the copy arriving with the player's replicated data and
changes nothing.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Inventory.Configure` | `[Server]` | nothing | Sets up item definitions and containers. |
| `Inventory.Add` | `[Server]` | `(boolean, string?, { string }?)` | Gives counted or one-of-a-kind items. |
| `Inventory.Remove` | `[Server]` | `(boolean, string?)` | Takes counted or one-of-a-kind items. |
| `Inventory.Move` | `[Server]` | `(boolean, string?)` | Moves items between containers. |
| `Inventory.SetData` | `[Server]` | `(boolean, string?)` | Replaces a unique item's data. |
| `Inventory.Count` | `[Server]` | `number` | Counts an item in one or all containers. |
| `Inventory.Has` | `[Server]` | `boolean` | Checks if a player holds enough. |
| `Inventory.Find` | `[Server]` | `(Item?, string?)` | Finds a unique item by id. |
| `Inventory.Get` | `[Server]` | `Contents?` | Returns a container's live contents. |
| `Inventory.Definition` | `[Server]` | `Definition?` | Returns an item's catalogue definition. |
| `Inventory.Check` | `[Server]` | `(boolean, string?)` | Validates saved holdings structure. |
| `Inventory.Stacks` | `[Server]` | `Kind` | Describes counted items to Trade. |
| `Inventory.Uniques` | `[Server]` | `Kind` | Describes unique items to Trade. |
| `Inventory.OnChanged` | `[Server]` | `Signal` | Fires when a change stays. |
| `Inventory.Get` | `[Client]` | `any` | Reads replicated holdings. |
| `Inventory.Count` | `[Client]` | `number` | Counts replicated holdings. |
| `Inventory.Observe` | `[Client]` | `any` | Subscribes to replicated holdings changes. |

### `Inventory.Configure`

`[Server]`

Sets up the catalogue and containers once after `Data.Configure`.

```luau
function Inventory.Configure(config: Config)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `config.Items` | `{ [string]: Definition }` | Required. Item definitions keyed by name. |
| `config.Containers` | `{ [string]: Container }?` | Containers each player holds. Defaults to `{ Bag = {} }`. |
| `config.Default` | `string?` | Container used when omitted. Required with more than one container. |

A `Definition` accepts these fields plus custom metadata:

| Field | Type | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `Unique` | `boolean?` | `false` | Held individually with an id and data. |
| `Limit` | `number?` | none | Maximum count one player may hold across all containers. |
| `Tradeable` | `boolean?` | `true` | Whether trade kinds include this item. |

A `Container` accepts:

| Field | Type | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `Capacity` | `number?` | none | Maximum number of entries held. |
| `Accepts` | `((id: string, definition: Definition) -> boolean)?` | none | Filter returning `true` for accepted items. |

Throws on a second call, before `Data` is configured, or on an invalid config.
Definitions and containers are copied and frozen; an `Accepts` that raises takes
nothing.

### `Inventory.Add`

`[Server]`

Gives a player a count of an item, or new one-of-a-kind items.

```luau
function Inventory.Add(player: Player, id: string, amount: number?, options: Options?): (boolean, string?, { string }?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who receives it. |
| `id` | `string` | The item, as named in the catalogue. |
| `amount` | `number?` | How many. `1` when left out. |
| `options` | `Options?` | `Container` to add to, and `Data` for each unique item made. |

**Returns**

`boolean` - `true` when all of it was given. `string?` - why it was not.
`{ string }?` - the id of each one-of-a-kind item made.

Each one-of-a-kind item gets its own copy of `Data`. Passing `Data` for a
counted item is refused.

### `Inventory.Remove`

`[Server]`

Takes a count of an item, or one unique item by id, from a player.

```luau
function Inventory.Remove(player: Player, key: string, amount: number?, container: string?): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who loses it. |
| `key` | `string` | A counted item's name, or a unique item's id. |
| `amount` | `number?` | How many. `1` when left out. |
| `container` | `string?` | Where to take it from. |

**Returns**

`boolean` - `true` when it was taken. `string?` - why it was not.

With no `container`, a counted item is taken from the default container, and a
one-of-a-kind item from whichever container holds it.

### `Inventory.Move`

`[Server]`

Moves a count of an item, or one unique item by id, to another container.

```luau
function Inventory.Move(player: Player, key: string, to: string, amount: number?, from: string?): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose items move. |
| `key` | `string` | A counted item's name, or a unique item's id. |
| `to` | `string` | Destination container. |
| `amount` | `number?` | How many. `1` when left out. |
| `from` | `string?` | Source container. Found as for `Remove` when left out. |

**Returns**

`boolean` - `true` when they moved. `string?` - why they did not.

The player's total count does not change. A one-of-a-kind item keeps its id and
data.

### `Inventory.SetData`

`[Server]`

Replaces the data table carried by a one-of-a-kind item.

```luau
function Inventory.SetData(player: Player, uid: string, itemData: { [string]: any }?): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who holds the item. |
| `uid` | `string` | The unique item's id. |
| `itemData` | `{ [string]: any }?` | New data table, or `nil` to clear it. |

**Returns**

`boolean` - `true` when it was replaced. `string?` - why it was not.

The item keeps a copy. Unstorable values or JSON payloads past the size limit
are refused and leave existing data untouched.

### `Inventory.Count`

`[Server]`

Counts how much of an item a player holds.

```luau
function Inventory.Count(player: Player, id: string, container: string?): number
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who to count for. |
| `id` | `string` | The item, as named in the catalogue. |
| `container` | `string?` | Container to check, or all containers when omitted. |

**Returns**

`number` - Count held, or `0` while data is not loaded.

### `Inventory.Has`

`[Server]`

Reports whether a player holds at least `amount` of an item across containers.

```luau
function Inventory.Has(player: Player, id: string, amount: number?): boolean
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who to check. |
| `id` | `string` | The item, as named in the catalogue. |
| `amount` | `number?` | Minimum required. `1` when left out. |

**Returns**

`boolean` - `true` when held count meets or exceeds `amount`.

### `Inventory.Find`

`[Server]`

Finds a one-of-a-kind item by its id across all containers.

```luau
function Inventory.Find(player: Player, uid: string): (Item?, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Who to search. |
| `uid` | `string` | The unique item's id. |

**Returns**

`Item?` - The live item with `Id` and `Data`, or `nil`. `string?` - the
container holding it.

Read the returned item; mutate it only through `SetData`.

### `Inventory.Get`

`[Server]`

Returns what one of a player's containers holds.

```luau
function Inventory.Get(player: Player, container: string?): Contents?
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Whose container to read. |
| `container` | `string?` | Container name, or the default container when omitted. |

**Returns**

`Contents?` - The live table with `Stacks` and `Items`, or `nil` while data is
not loaded.

Read the returned table; mutate it only through the kit.

### `Inventory.Definition`

`[Server]`

Returns the catalogue definition for an item.

```luau
function Inventory.Definition(id: string): Definition?
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | The item's name. |

**Returns**

`Definition?` - The frozen definition, or `nil` if not in the catalogue.

### `Inventory.Check`

`[Server]`

Reports whether saved holdings match the kit's structure.

```luau
function Inventory.Check(data: { [string]: any }): (boolean, string?)
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `data` | `{ [string]: any }` | The player data table to validate. |

**Returns**

`boolean` - `true` when every count is a positive whole number, every unique
item is well formed, and no id repeats. `string?` - the first fault.

Pass it as `Validate` to `Data.Configure`, or call it from your own check.

### `Inventory.Stacks`

`[Server]`

Describes a container's counted items to the Trade kit.

```luau
function Inventory.Stacks(container: string?): Kind
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `container` | `string?` | Container to trade from and into. Default when omitted. |

**Returns**

`Kind` - A kind table for `Trade.Configure`.

Throws before `Configure`, and for an unconfigured container.

### `Inventory.Uniques`

`[Server]`

Describes a container's one-of-a-kind items to the Trade kit.

```luau
function Inventory.Uniques(container: string?): Kind
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `container` | `string?` | Container to trade from and into. Default when omitted. |

**Returns**

`Kind` - A kind table for `Trade.Configure`.

The other player in a trade sees each offered item's `Id` and `Data`. Throws
before `Configure`, and for an unconfigured container.

### `Inventory.OnChanged`

`[Server]`

Fires for each change that stays.

```luau
Inventory.OnChanged: Signal<(player: Player, change: Change) -> ()>
```

| Field | Meaning |
| :--- | :--- |
| `Action` | `added`, `removed`, `moved`, or `changed`. |
| `Key` | The item's name, or a one-of-a-kind item's id. |
| `Amount` | How many. |
| `Container` | Where it was added, removed from, or moved from. |
| `To` | Where it was moved to. |
| `Made` | The ids of one-of-a-kind items an add made. |

Changes inside `Data.Transact` fire once the transaction commits, never when
undone. Trades through `Stacks` or `Uniques` fire `Trade.OnCompleted` instead.

### Client calls

`[Client]`

| Call | Returns |
| :--- | :--- |
| `Inventory.Get(container?)` | That container's contents, or every container's when left out. |
| `Inventory.Count(id, container?)` | How many this player holds. |
| `Inventory.Observe(callback, owner?, container?)` | A subscription. The callback runs on every change. |

Each is refused on the server, where `Twill.Kits.Inventory` is the server half.

## Limits

| Limit | Value | Set by |
| :--- | ---: | :--- |
| Largest count of one item | 2^53 | Exact numbers |
| One-of-a-kind items made per call | 100 | Fixed |
| Data on one item, as JSON | 4096 bytes | Fixed |
| Item or container name | 64 characters, no dot | Fixed |
