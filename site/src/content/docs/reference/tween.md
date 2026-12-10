---
title: Tween
description: Values moved over time, every one of them on a single loop
---

```luau
local Tween = require("@game/ReplicatedStorage/Twill").Tween

Tween.Play(gui, { Position = UDim2.fromScale(0.5, 0.5) }, { Time = 0.4 })
local door = Tween.new(model, { Pivot = openCFrame }, { Time = 1 }, bag)
door:Play()
```

A tween here is a table, not an `Instance`. Every tween in the game shares one
connection that exists only while something is playing, so a frame costs the
writes it makes and nothing else, and a place that tweens nothing pays nothing.

The loop runs on `PreRender` on a client and on `PostSimulation` on a server.

## What it moves

`TweenService` reaches properties. This reaches four things:

| Written as | Moves |
| :--- | :--- |
| `Transparency = 1` | A property of the instance. |
| `["@Charge"] = 100` | An attribute, named with a leading `@`. |
| `Pivot = cframe` | A `PVInstance`, through `PivotTo`. |
| `Scale = 2` | A `Model`, through `ScaleTo`. |

`Scale` resizes a `Model` only. On any other instance it is that instance's own
property, so `Scale` on a `UIScale` or a `SpecialMesh` moves like
`Transparency` does. A model's `Scale` has to end above zero.

Nine types can be moved: `number`, `boolean`, `Vector2`, `Vector3`, `UDim`,
`UDim2`, `CFrame`, `Color3`, and `NumberRange`.

A plain table works as a target too, which makes a tween testable without a
DataModel and lets you drive a number nothing on screen owns yet.

```luau
local counter = { Coins = 0 }

Twill.Tween.Play(counter, { Coins = 500 }, { Time = 2 })
```

A destination given as an array of two or three values is a Bezier curve through
control points rather than a straight line. The first entry is the destination,
and the rest are control points: one for a quadratic Bezier, two for a cubic.
`Vector2`, `Vector3`, `UDim2`, and `CFrame` can be curved; all other types move
straight.

```luau
Tween.Play(part, {
	Position = { finish, controlOne, controlTwo },
}, { Time = 1.5 })
```

`Color3` values interpolate through Oklab rather than raw RGB channels, so blue
reaching yellow passes through green instead of grey. Out-of-gamut channels are
clamped back into screen range.

## Property ownership

Starting a tween takes every property it moves away from whoever held it, and
the older tween is cancelled rather than left fighting for the same field.

```luau
local slow = Tween.new(gui, { Position = there }, { Time = 4 })
local fast = Tween.new(gui, { Position = elsewhere }, { Time = 0.2 })

slow:Play()
fast:Play()   -- slow is cancelled, and Position is now fast's
```

This is per property and per target, so two tweens moving different fields of
the same instance never disturb each other.

## Server replication

Tweening an `Instance` on the server sends every frame of it to every client,
and Twill refuses it rather than letting that cost arrive unannounced.

```luau
Tween.Play(part, { Transparency = 1 }, { AllowServer = true })
```

Tween on the client where you can. Pass `AllowServer` when the replication is
the point, which it is for a door every player has to agree about. The guard is
about replication, so tweening a plain table on the server is ordinary and is
never refused.

## Lifetimes and scope

A tween belongs to the bag given as its last argument, and to the framework's
own bag when that is left out, so nothing here is ever left running with no
owner.

```luau
Tween.new(gui, { Position = there }, { Time = 1 }, Twill.Scope.Player(player))
```

A tween whose target instance is destroyed ends itself and reports `gone`.
`Tween.Play` tidies itself away once it stops, which makes it safe to call and
forget.

A tween does not replicate and does not sequence. Making every player agree
about a moving door is a job for [Net](/reference/net/) and
[Replication](/reference/replication/), which send the decision rather than the
frames. Chaining uses `Completed:Connect` explicitly.

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |
| `Tween.new` | Server, Client | `Tween` | Builds a tween ready to play. |
| `Tween.Play` | Server, Client | `Tween` | Builds, plays, and cleans up on stop. |
| `Options` | Server, Client | type | Timing, easing, repeat, rate, server options. |
| `Tween:Play` | Server, Client | `Tween` | Starts or resumes the tween. |
| `Tween:Pause` | Server, Client | `Tween` | Pauses without resetting progress. |
| `Tween:Cancel` | Server, Client | `Tween` | Stops and fires `Stopped("cancelled")`. |
| `Tween:Reset` | Server, Client | `Tween` | Stops, restores start values, fires `Stopped`. |
| `Tween:IsPlaying` | Server, Client | `boolean` | Reports whether tween is currently playing. |
| `Tween:Destroy` | Server, Client | none | Stops and releases all resources. |
| `Tween.Completed` | Server, Client | `Signal` | Fires on finishing the last round. |
| `Tween.Stopped` | Server, Client | `Signal` | Fires on `cancelled`, `gone`, or `faulted`. |
| `Tween.Active` | Server, Client | `number` | Counts currently playing tweens. |
| `Tween.Is` | Server, Client | `boolean` | Reports whether a value is a `Tween`. |

### `Tween.new`

`[Server]` | `[Client]`

Builds a tween and leaves it standing, ready to be played.

```luau
function Tween.new(
	target: Instance | Values,
	values: Values,
	options: Options?,
	owner: Scope.Bag?
): Tween
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `target` | `Instance \| { [string]: any }` | What holds the values that are to move. |
| `values` | `Values` | What each name should reach. An array of two or three curves it. |
| `options` | `Options?` | How long it takes and how it is shaped. |
| `owner` | `Scope.Bag?` | The bag it belongs to. The framework's own when left out. |

**Returns**

`Tween` - The tween, not yet playing.

A tween left without an owner stays in the framework's bag until it is
destroyed, or until an `Instance` target is destroyed. A table target never is,
so code that builds tweens on tables in a loop passes an owner or calls
`Destroy`. `Tween.Play` lets itself go when it finishes.

Throws when the target is neither an `Instance` nor a table, when no values are
given, or when a server tweens an `Instance` without `AllowServer`. Throws when
a name is unknown, unwritable, or given the wrong type, or when a model's
`Scale` would end at zero or below. Also throws when any part of a value or
control point is not finite.

Every destination is checked and every write is tried once at the starting value
while the tween is built, so a tween that would fail fails here rather than
mid-flight.

### `Tween.Play`

`[Server]` | `[Client]`

Builds a tween, plays it at once, and tidies it away when it stops.

```luau
function Tween.Play(
	target: Instance | Values,
	values: Values,
	options: Options?,
	owner: Scope.Bag?
): Tween
```

**Returns**

`Tween` - The tween, already playing, and gone once it is over.

Takes and refuses exactly what `Tween.new` does.

### `Options`

```luau
export type Options = {
	Time: number?,
	EasingStyle: (string | Easing.Curve)?,
	EasingDirection: string?,
	DelayTime: number?,
	RepeatCount: number?,
	Reverses: boolean?,
	FPS: number?,
	AllowServer: boolean?,
}
```

| Field | Default | Meaning |
| :--- | :--- | :--- |
| `Time` | 1 | Seconds one round takes. Finite and above zero. |
| `EasingStyle` | `"Quad"` | A style name, or a curve of your own taking and returning a number. |
| `EasingDirection` | `"Out"` | `In`, `Out`, `InOut`, or `OutIn`. |
| `DelayTime` | 0 | Seconds to wait before each round, as the engine's `TweenInfo` does. Finite, zero or more. |
| `RepeatCount` | 0 | Extra rounds after the first. Below zero repeats forever. Finite. |
| `Reverses` | `false` | Whether a round travels back before it counts as done. |
| `FPS` | every frame | Write no more often than this many times a second. Finite and above zero. |
| `AllowServer` | `false` | Whether an `Instance` may be tweened on a server. |

Eleven easing styles are available: `Linear`, `Quad`, `Cubic`, `Quart`, `Quint`,
`Sine`, `Exponential`, `Circular`, `Back`, `Elastic`, and `Bounce`. Each is
written once as its `In` curve and the other three directions are derived from
it, so a family is right or wrong in one place rather than in four.

A curve of your own is sampled at five points when it is given, and refused
there if any of them is not a finite number, rather than failing mid-flight. A
curve may leave the range zero to one on the way, which is what `Back` and
`Elastic` do.

```luau
Twill.Tween.Play(gui, { Position = there }, {
	EasingStyle = function(alpha: number)
		return alpha * alpha
	end,
})
```

`FPS` is for the deliberately stepped look, a health bar ticking rather than
sliding, and for cutting the cost of a tween nobody is looking closely at. The
final write always lands whatever the rate.

### `Tween:Play`

`[Server]` | `[Client]`

Starts the tween, picking up where a pause left it, and starting over after an
arrival.

```luau
function Tween:Play(): Tween
```

**Returns**

`Tween` - The tween itself, so calls chain.

Throws when the tween has been destroyed. Playing one that is already playing
does nothing.

### `Tween:Pause`

`[Server]` | `[Client]`

Holds the tween where it is, so playing again carries on from there.

```luau
function Tween:Pause(): Tween
```

`Stopped` does not fire, since the caller already knows.

### `Tween:Cancel`

`[Server]` | `[Client]`

Stops the tween and forgets how far it got, leaving the values where they are.

```luau
function Tween:Cancel(): Tween
```

`Stopped` fires with `cancelled`.

### `Tween:Reset`

`[Server]` | `[Client]`

Stops the tween and puts every value back where it started.

```luau
function Tween:Reset(): Tween
```

`Stopped` fires with `cancelled`.

### `Tween:IsPlaying`

`[Server]` | `[Client]`

Answers whether the tween is on the loop right now.

```luau
function Tween:IsPlaying(): boolean
```

### `Tween:Destroy`

`[Server]` | `[Client]`

Ends the tween for good and lets go of everything it held.

```luau
function Tween:Destroy()
```

Does nothing the second time.

### `Tween.Completed`

`[Server]` | `[Client]`

A [Signal](/reference/signal/) firing when the tween reaches the far end of its
last round. It does not fire for a cancel, a pause, or a failure.

### `Tween.Stopped`

`[Server]` | `[Client]`

A [Signal](/reference/signal/) carrying why a tween stopped when the stop was
not the caller's doing.

| Reason | Means |
| :--- | :--- |
| `cancelled` | `Cancel` or `Reset` ran, or a newer tween claimed a property. |
| `gone` | The target instance left the world. |
| `faulted` | A write failed, and the tween was stopped so the rest keep running. |

A fault is also written to the log at `Error` under `Twill.Tween`, carrying what
went wrong.

### `Tween.Active`

`[Server]` | `[Client]`

Returns how many tweens are playing right now across the whole game.

```luau
function Tween.Active(): number
```

This is the number to watch when you suspect something is being left running.

### `Tween.Is`

`[Server]` | `[Client]`

Answers whether a value is one of these tweens.

```luau
function Tween.Is(value: any): boolean
```

## Limits

| Limit | Value |
| :--- | ---: |
| Control points on a curve | 1 or 2 |
| Easing styles | 11 |
| Types that can be moved | 9 |
| Types that can be curved | 4 |
| Samples taken from a custom curve | 5 |
