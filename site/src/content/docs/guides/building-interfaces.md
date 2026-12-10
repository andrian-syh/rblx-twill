---
title: Build interfaces from data
description: Describe a screen as a table, build it in one pass, and follow state without a view layer
---

Building Roblox UI imperatively repeats the same boilerplate: create an
instance, assign properties, set `Parent`, and look up labels again later with
`FindFirstChild`. Use [`Tree`](/reference/tree/) to declare an interface as a
data table, build it in one pass, and bind named `Ref` instances to replicated
state.

`Tree` is a builder rather than a reactive view framework. It has no
reconciliation loop and works best for HUDs and static panels.

Prerequisites: [`Replication`](/reference/replication/),
[`Scope`](/reference/scope/), and [`Format`](/reference/format/).

## Describe it

Six keys are reserved by `Tree`: `ClassName`, `Name`, `Children`, `Attributes`,
`Events`, and `Ref`. Every other key in a spec table is assigned as an instance
property.

```luau title="ReplicatedStorage/Client/Controllers/CounterUi"
local Twill = require("@game/ReplicatedStorage/Twill")

local root, refs = Twill.Tree.Build({
	ClassName = "Frame",
	Name = "CoinCounter",
	Size = UDim2.fromOffset(200, 44),
	BackgroundTransparency = 0.3,

	Children = {
		{
			ClassName = "UICorner",
			CornerRadius = UDim.new(0, 8),
		},
		{
			ClassName = "TextLabel",
			-- Named in refs so code never hunts with FindFirstChild.
			Ref = "Amount",
			Size = UDim2.fromScale(1, 1),
			BackgroundTransparency = 1,
			Text = "0",
		},
	},
}, playerGui)

refs.Amount.Text = "ready"
```

## Follow state

Pair a `Ref` with `Replication.Subscribe` so UI updates whenever the server
changes replicated data.

```luau title="ReplicatedStorage/Client/Controllers/HudController"
local Twill = require("@game/ReplicatedStorage/Twill")

local HudController = {}

function HudController.Start()
	local root, refs = Twill.Tree.Build(HUD_SPEC, playerGui)

	-- Fires immediately if Data.Coins already arrived, so no separate init draw.
	Twill.Replication.Subscribe("Data.Coins", function(coins)
		refs.Amount.Text = Twill.Format.Comma(coins or 0)
	end)
end

return HudController
```

## Bind a whole panel

For panels with many fields, write a small local `bind` helper in your
controller rather than repeating `Subscribe` boilerplate.

:::caution[Give a per-player binding a bag]
Passing no `bag` leaves a `Replication.Subscribe` callback alive until the
client session ends, holding a strong reference to `instance`. That works for a
permanent HUD, but leaks memory for UI built per character, popup, or list
row. Pass a [`Scope`](/reference/scope/) bag whenever the UI has a shorter
lifetime.
:::

```luau
local function bind(path: string, instance: Instance, property: string, show: ((any) -> any)?)
	Twill.Replication.Subscribe(path, function(value)
		(instance :: any)[property] = if show then show(value) else value
	end, bag)
end

bind("Data.Coins", refs.Coins, "Text", Twill.Format.Comma)
bind("Data.Level", refs.Level, "Text", tostring)
bind("Data.Boost", refs.BoostIcon, "Visible")
```

## Handle input

`Events` connects signals by name after all properties and attributes are set,
so `GetPropertyChangedSignal` handlers see only changes made after `Build`.

```luau
{
	ClassName = "TextButton",
	Text = "Buy",
	Events = {
		Activated = function()
			local bought, message = Remotes.BuyItem:Ask("sword")

			if not bought then
				showToast(message)
			end
		end,
	},
}
```

Children are built after `Events` connects, so a callback that could fire
immediately should not assume child instances already exist.

## Reuse a spec

A spec is plain data, so a helper function can generate repeated rows or slots.
`Tree.Build` collects every `Ref` across all depths into one flat table; when
two nodes share a `Ref`, the later one overwrites the earlier one. Give
repeated nodes unique `Ref` names.

```luau
local function slotSpec(index: number)
	return {
		ClassName = "Frame",
		Name = `Slot{index}`,
		LayoutOrder = index,
		Size = UDim2.fromOffset(64, 64),

		Children = {
			{ ClassName = "TextLabel", Ref = `Label{index}`, Text = "" },
		},
	}
end

for index = 1, 9 do
	Twill.Tree.Build(slotSpec(index), inventoryFrame)
end
```

## Clean up

`Events` connections disconnect automatically when `root` is destroyed. UI
inside `PlayerGui` clears when the player leaves.

For UI or world instances with shorter lifetimes, pass a `Scope` bag as the
third argument to `Tree.Build` and add subscriptions to the same bag:

```luau
local root = Twill.Tree.Build(spec, workspace, bag)
bag:Add(Twill.Replication.Subscribe("Data.Coins", onCoins))
```

## When to bring a UI library

`Tree` builds an instance tree once and mutates properties in place. When your
UI layout changes shape dynamically with state (variable-length lists, swapping
tabs, conditional subtrees), use a reactive UI library for those views while
keeping Twill for data, networking, and lifecycle.

## Verify it works

1. Start Play Solo and inspect `PlayerGui` in Explorer to confirm `CoinCounter`
   and its child `TextLabel` appear with the expected properties.
2. Update `data.Coins` on the server (or via `Replication.SetFor`) and confirm
   `refs.Amount.Text` updates immediately on the client.
3. Close any temporary `bag` and confirm the built `root` instance is destroyed
   and its `Replication.Subscribe` callbacks stop firing.
