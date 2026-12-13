# Changelog

All notable changes to Twill are recorded in this file.

The format follows [Keep a Changelog
1.1.0](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic
Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).

- Each version opens with a one-sentence summary.
- **Migration** comes next, whenever a version asks you to change your code.
- Then come the standard sections, in this order: Added, Changed, Deprecated,
  Removed, Fixed, Security.
- A section with nothing in it is left out.

## [Unreleased]

## [2.3.1] - 2026-12-13

Twill 2.3.1 keeps trying a failed final write while a server closes, leaves
`ProcessReceipt` to a game that owns it, and fixes two smaller defects.

### Added

- `Store:CloseAsync(patience?)` ends every session a store holds on this
  server and waits until each key is given up, answering how many were still
  held.

### Fixed

- A server that closed while storage failed gave up on a key as soon as its
  last write failed, without trying again in the time left or logging that the
  key was still held. Closing now keeps trying until each key is given up or
  the 25 seconds run out, and logs how many were still held.
- Configuring `Admin` with Twill's own commands took over
  `MarketplaceService.ProcessReceipt`, because registering the `pass` command
  loaded `Monetization`. A game that answered receipts itself stopped granting
  purchases. The `pass` command now loads `Monetization` only when it runs.
- A webhook report longer than 1900 characters could be cut inside a
  character, and the report was lost behind a script error of its own. A
  report is now cut between characters, and a report that cannot be encoded
  is logged as a failed post.
- `Reward.Offline` began stamping a player's last sighting only after a kept
  collection. When `Offline.Grant` refused, the whole session of play counted
  as time away on the next join. The stamp now starts at the first call in a
  session, collected or not, and a retry in that session still counts from the
  sighting before it began.

## [2.3.0] - 2026-11-08

This release fixes the findings of a full code and documentation audit: a
purchase that could pay twice, a moderation gap, lost leaderboard writes, and
sixteen smaller defects, and brings the reference pages back in line with the
code.

### Migration

- A `Monetization.HandleProduct` handler must not yield. It now runs inside
  `Data.Transact`, so a handler that yields is undone, and its receipt fails
  again on every retry. Move slow work into `Data.Defer`, which runs once the
  reward is kept.

### Added

- `Authorization.GetUserRank(userId)` returns the rank the `Users` table names
  for a user, whether or not that user is on this server.

### Changed

- On a client, `Net.IsReady`, `Net.OnReady` and `Net.AwaitReady` now report
  that the client is connected. They no longer wait for every declared remote
  to be numbered, so a remote the server never declares holds up nothing else.
  Calls on a remote not yet numbered are still held and sent once it is.
- The warning for a remote only the client declares now reads `its calls are
  held and never sent`, which is what happens to them.
- The `Monetization` failure log now reads `product 123 was not granted to 'X':
  <reason>` and covers a handler that threw, yielded, or left data that fails
  `Validate`.

### Fixed

- A product handler that threw partway through kept what it had written, and
  Roblox's retry paid the reward again. A handler that yielded could save the
  reward without the record of the purchase, so the player was paid again on
  their next visit. The reward and the record are now kept together or not at
  all.
- A board closing with the server, or destroyed, while a timed write was under
  way stopped at once and lost every change made during that write. It now
  waits for that write, keeps writing until nothing is waiting or 25 seconds
  pass, and logs an `Error` with the number of changes lost.
- A client that declared a remote the server never declares, before the network
  came up, received no replicated state for the whole session. Replication now
  asks for its first view on its own remote alone.
- A navigation agent stopped in the same moment it was given a goal, or while
  it waited for a new route after a blockage, still walked to that goal after
  `Cancelled` had fired.
- A `Signal:Wait` with a timeout, woken by `DisconnectAll` or `Destroy`, was
  woken a second time when the timeout ran out. A thread waiting on something
  else by then resumed early with no values, and a thread in `task.wait` raised
  an error.
- A `Signal` listener that disconnected and reconnected the listener after it,
  during a firing, ended that firing early, so the listeners after it were not
  called.
- `Replication.Mutate` and `MutateFor`, on a key with a validator, kept an
  in-place edit the validator refused, and the next write sent it. The
  transform now works on a copy for such a key.
- A rank given with `Authorization.SetRank` while a slow `Resolve` was still
  running was overwritten when `Resolve` returned.
- `Serialize.FindUnstorable` passed a table key that was not valid UTF-8, so
  `Data.Edit` accepted it and the save failed later. Such a key is now reported
  as `a key that is not valid UTF-8`.
- A call to a player from a `PlayerAdded` listener that ran before Net's own
  was dropped. Net now creates a player's outgoing buffers on first use.
- `Bag:Remove`, given the object rather than its key, left the key pointing at
  the closed object, so `Bag:Get` still returned it.
- `Scope.Alive` for a character whose humanoid had already died stayed open
  until the character was removed. It now closes at the end of the frame.
- A `NumberRange` tween with an overshooting easing, such as `Back` or
  `Elastic`, could build a range whose minimum passed its maximum and stop as
  faulted. The two ends are now kept in order.
- `Format.Abbreviate(999.999)` returned `1000.00`. A fraction that rounds to a
  thousand now moves to the next tier, `1.00K`.
- `Data.Configure` with a branch named `main` raised, yet left Data marked as
  configured with no store, so a corrected second call was refused. The name is
  now checked before anything is kept.
- `Serialize.FindUnstorable` on a table that contains itself ended in a stack
  overflow. It now reports `a table that contains itself`, so `Data.Edit`
  refuses the write.
- `Format.Digits` given text that is not digits raised an unrelated
  `string.format` error. It now raises `Format.Digits expects a string of
  digits`.
- `Store.Mock` accepted a transform that yields, so a `Validate` that waits
  passed in Studio and failed against real storage. The stand-in store now
  refuses it, as storage does.
- Reference pages that disagreed with the code are corrected: the Log error
  handler example, Schema messages and byte lengths, BigNumber division by
  zero, Net readiness, Replication subscriptions, Navigation's queue, Tween
  `DelayTime`, Lifecycle hook threading, Shared limits and errors, `Validate`
  in Data and Store, the cost of `Replicate`, Limit and Config notes.
  Troubleshooting now lists every message Twill logs.

### Security

- The `moderation` command let a moderator kick, ban or unban a user of equal
  or higher rank who was not on the same server, including the owner, across
  the whole experience. A user who is away is now checked at the rank the
  `Users` table names for them. A rank only `Resolve` decides is still unknown
  while that user is away; list owners and administrators in `Users`.

## [2.2.0] - 2026-10-26

Twill 2.2 adds the Reward kit and `Remote:TryAsk`, and the server refuses
numbers that are not finite and text that is not UTF-8 from a client.

### Migration

- The server now refuses a call from a client that carries a number that is not
  finite (NaN or either infinity) or text that is not valid UTF-8. A remote that
  has to accept either declares that field with `Types.Unchecked(token)`, or
  sends raw bytes as `Types.Buffer`. The client still reads whatever the server
  sends.

### Added

- The Reward kit, `Twill.Kits.Reward`, for daily claims, streaks and time away.
  A claim and its reward are kept in one `Data.Transact`, so a grant that is
  refused leaves the day open, and asking again on a claimed day changes
  nothing. Days are numbered from a reset hour in UTC on the server's clock.
  Each track keeps or resets its place after a missed day, forgives the days
  its `Grace` allows, and can be mended before the next claim at a price the
  game sets. `Reward.Offline` hands the game the seconds a player was away,
  once per session and held under a cap. See the
  [Reward kit](https://andrian-syh.github.io/rblx-twill/kits/reward/) page.
- `Remote:TryAsk`, which returns how a question ended (`Answered`, `Refused`,
  `TimedOut` or `Unsent`) before the answer, so a refusal, a timeout and an
  answer of `nil` can be told apart. `Ask` is unchanged.
- `Types.Unchecked(token)`, for a field the server reads without refusing
  non-finite numbers or text that is not UTF-8.
- A client that declares a remote differently from the server leaves that remote
  unsent and logs an error naming it, instead of misreading every call on it.

### Changed

- Sending a call no longer builds a table, a closure or a mark per call. On a
  server, `FireClient` with flushing went from 1.30 to about 0.9 microseconds per
  call in Studio, and the garbage per call from 389 to 20 bytes.
- `FireClients`, `FireAllClients` and `FireAllExcept` encode a call once and copy
  it into each player's message, unless it carries an instance.
- An array of bounded strings, `Types.Array(Types.String(n))`, is sent as one
  run, which writes it about 45% faster and reads it about 12% faster.
- The codec modules run as native code where the engine allows it, which is on
  the server. Writing and reading are 23% to 54% faster there.
- Answers to `Ask` leave with the asker's next message, in the same frame,
  rather than one message per answer.
- A question runs on a reused thread, so a handler that yields holds up no other
  call in the same message. One player may have 16 questions open at once; the
  next is answered with `Reject` and counted as `Busy`.
- A refusal by `Schema`, `Validate` or a failed handler is sent as a refusal that
  carries the `Reject` values. `Ask` returns them as before; `TryAsk` reports
  `Refused`.
- A client's message stays under 16 KB. A single call larger than that is
  refused at the client and counted as `Oversize`.

### Fixed

- `Types.TweenInfo` can be declared. It was listed but had no encoding, so a
  remote declared with it raised "unknown type".
- A client message between about 24 KB and 60 KB was always refused by the
  server's byte budget, taking every call in it along, because a client split
  messages at 60 KB while the server admits at most 24000 bytes at once.
- A `Static` or `Enum` value read from a place that was never declared is
  refused, where it arrived as `nil`.
- A message the engine refuses to send costs only itself; it no longer stopped
  the rest of that frame's sends to other players.

### Security

- The server refuses non-finite numbers and invalid UTF-8 from a client. A
  negative infinity passes a check such as `balance >= price`, and invalid UTF-8
  makes a data store save fail partway through a trade.
- A call that arrives on the other remote than its declaration names is refused
  and counted as `Channel`.
- An answer has to name the remote it was asked on to reach the waiting thread.
- A flood of refused questions no longer makes the server send one message per
  refusal.

## [2.1.2] - 2026-10-11

Twill 2.1.2 lets `Tween` move the `Scale` of a `UIScale`, and refuses two
destinations when a tween is built that used to go wrong later.

### Fixed

- `Tween` moves `Scale` as a property on any instance that is not a `Model`,
  such as a `UIScale` or a `SpecialMesh`. It refused every such tween with "has
  no scale to tween", because it read `Scale` as a model's size on every
  instance. On a `Model`, `Scale` still goes through `ScaleTo`.
- `Tween.new` and `Tween.Play` refuse a `Vector2`, `Vector3`, `UDim`, `UDim2`,
  `CFrame`, `Color3` or `NumberRange` with a part that is not finite. Only a
  `number` was checked, so building such a tween wrote a broken value to the
  target. A part given one moved far below the world.
- `Tween.new` and `Tween.Play` refuse a `Scale` of zero or below on a `Model`.
  Such a tween was built, then stopped with `faulted` on the frame that reached
  a size `ScaleTo` does not take.

## [2.1.1] - 2026-10-06

Twill 2.1.1 keeps a player's key whole when storage fails, and the Trade kit
checks more before a trade is agreed.

### Added

- The Trade kit takes `Ready` and `Confirm` only for the offers a player was
  last shown. Each change to an offer is counted, the count is in the view as
  `Session.Version`, and the client half sends it with both asks. An ask that
  names an older count is turned down with a notice.
- A trade kind may have a `Describe` function. What it returns is sent to the
  other player as `Detail` on each offered entry, so they see what an item
  carries before agreeing. `Trade.Unique` and `Inventory.Uniques` describe
  their items already.
- `Cooldown` in `Trade.Configure` keeps both players from trading again for a
  number of seconds after a completed trade. It defaults to 0.
- A handle from `Store` has `Size`, the length of what its last write stored.
  The store warns once when a key passes 3,000,000 of the 4,194,304 characters
  it may hold.
- `Store.Mock` fails calls before or after they write, and runs a transform
  twice, through `Mock.Fail`, `Mock.Rerun` and `Mock.Steady`.

### Changed

- `CanTrade` in `Trade.Configure` also receives both offers, and runs on every
  offer as well as at the invite, the accept and the swap. A game can refuse by
  item, such as a paid item for a player Roblox does not allow to trade one. A
  rule that takes only the two players works as before.
- `Store.New` refuses a config that could not work: a field of the wrong type,
  a number that is not above zero, `Attempts` that is not whole, or
  `AssumeDead` no longer than `AutoSave`. `Data.Configure` refuses a `Version`
  that is not a whole number, and a migration keyed outside 2 to `Version`,
  which would never run. A config with one of these faults used to be accepted
  and throws on this release.
- `Store` finds a value storage cannot keep before asking storage, refuses the
  write, and names the field in the log. Each save used to fail after every
  retry with storage's own message.
- `Store.Mock` stores a value as storage would hand it back, holds it to the
  size limit, and waits a frame after a write as well as before it.
- A failed storage call waits a varying time before its next try, so servers
  that failed together do not retry together.

### Fixed

- A last write that storage failed was never tried again. The key stayed held
  until another server took it, and changes since the last save were lost.
  `Store` tries the last write again until it lands or the key is taken.
- A player who left while storage was failing and returned to the same server
  got what storage last held, without the changes still unsaved on that
  server. The returning session starts from those changes.
- A thread stopped while waiting on a `Store` call left its key jammed, so no
  later save or load of that key finished on that server. Every call runs on
  its own and frees the key.
- `Data.SaveNow` confirmed a change made after the write had read the data,
  although that change was not stored. What a write stores is fixed when it
  reads the data, and `verify` is given exactly that.
- A change sent with `Data.Edit` to a user on another server was applied twice
  when storage reported a failure for a write that had landed.
- A key taken as the server began to close was left held, so the next server
  waited for it. It is given up at once.
- A key written in a newer envelope format was read as the current one and
  written back in the older format. It is left alone, as any key the store
  cannot read is.
- Stored data whose version is not a number failed the load with an unrelated
  message. The message names the cause, and the data is left as it was.
- A trade between two players whose containers were full was refused for lack
  of room, although the swap would have fitted. Both sides give up their offer
  before either receives.
- A trade whose swap was made, and whose completion then raised, was shown to
  both players as failed. It is shown as completed, with `Saved` set to
  `false`.
- A reason returned by `CanTrade` that was not a string was sent to the client
  as it was. The kit's own message is sent instead.

## [2.1.0] - 2026-10-05

Twill 2.1 adds the Inventory and Wallet kits, and `Data.Transact`, which keeps
several changes to a player's data together or undoes them all.

### Added

- `Data.Transact` makes several changes to a player's data as one. When the
  change raises, yields, or leaves data the store's `Validate` check refuses,
  every change is undone and the reason is returned. A purchase that spends and
  grants inside one call cannot do only half.
- `Data.Defer` runs an effect once a player's open transaction is kept, and
  never when it is undone. Use it for signals and analytics that must not report
  a change that did not stay.
- The Inventory kit, at `Twill.Kits.Inventory`. It holds counted items and
  one-of-a-kind items in named containers, each with its own capacity. Every
  change is made whole or refused with a reason: a count never passes what is
  held, a container never passes its capacity, and an item never passes the most
  a player may own. Equipping is a move into another container.
- The Wallet kit, at `Twill.Kits.Wallet`. It holds any number of currencies per
  player. A spend the balance does not cover is refused, as is a total past the
  currency's ceiling, so a balance never goes below zero and nothing earned is
  dropped without a reason. A currency marked `Big` stays exact at any size, and
  one marked `Track` reports each earn and spend to the Roblox economy
  dashboard.
- `Inventory.Stacks`, `Inventory.Uniques` and `Wallet.Kind` describe a container
  or a currency to the Trade kit, so a trade keeps to the same capacity, limits
  and ceilings.
- `Inventory.Check` and `Wallet.Check` report whether saved holdings and
  balances are well formed, for use in the `Validate` check of `Data.Configure`.

## [2.0.0] - 2026-09-26

Twill 2 installs as two ModuleScripts both named `Twill`, one per side, with
kits inside them, and adds traffic counting and the first kit, Trade.

### Migration

- Replace `ReplicatedStorage.Twill` and the `ServerScriptService.TwillServer`
  folder with the two modules from the release. A `TwillServer` folder left in
  place is reported at boot, and nothing reads it.
- Rename every server path: `@game/ServerScriptService/TwillServer/` becomes
  `@game/ServerScriptService/Twill/`, and `ServerScriptService.TwillServer`
  becomes `ServerScriptService.Twill`, including `WaitForChild("TwillServer")`.
- Paths under `ReplicatedStorage.Twill` do not change.
- Server code may keep requiring `ReplicatedStorage.Twill`. The server entry,
  `require("@game/ServerScriptService/Twill")`, hands back the same root and
  also checks that both modules come from the same release.

### Added

- `Net.GetStats` reports what each side sent, received and refused: messages,
  calls, bytes and instances each way, calls and bytes per remote, and every
  refusal by its reason. `Net.ResetStats` starts the count over, so a window of
  play can be measured on its own. Studio reports no traffic, so this is how
  bandwidth is measured on a live server.
- `twill traffic` in the admin console shows the same count: bytes and average
  kbps each way, refusals by reason, and the five busiest remotes.
- A guide to the checks Studio cannot run: measuring traffic and proving
  teleports on a live server.
- `Data.Check` runs a store's `Validate` check on data without saving it, so a
  change can be tried on a copy first.
- `Twill.Kits` reaches kits: a kit's server half on the server, its client half
  on a client. Kits ship inside Twill and load only when named, so an unused
  kit costs nothing.
- The Trade kit, the first kit, at `Twill.Kits.Trade`. It runs trades between
  two players on one server, from invite to saved result, and cannot duplicate
  or lose an item: every item is checked again at the swap, the swap is tried on
  copies and checked by `Validate` first, and both players are saved before the
  trade lets go.
- Requiring `ServerScriptService.Twill` refuses to start when
  `ReplicatedStorage.Twill` is missing or comes from another release, naming
  both versions.

### Changed

- The server half is the ModuleScript `ServerScriptService.Twill` rather than
  the folder `ServerScriptService.TwillServer`. Both sides now have one thing to
  require, and both hand back the same root.
- A missing server half now names a Twill 1 folder left in place, when that is
  the cause.

### Fixed

- `Limit.Throttle` stayed silent for the first report of each key during a
  server's first moments, as long as its interval: on a freshly started server,
  the first refused call or failed write in that window went unreported. The
  first report now always speaks.
- A log line from a script whose name only began with `Twill`, such as
  `TwillShop`, was treated as coming from inside Twill, so it named no call
  site. Only the two Twill roots and what sits under them count as Twill now.

## [1.10.0] - 2026-09-25

Six new modules cover configs, asynchronous work, pooling, cross-server budgets,
teleports and leaderboards, and player data can now refuse to save a state that
fails your own check.

### Migration

- `Admin.Cmdr` is Cmdr v1.13.0. Calling a registry method through the Cmdr
  object, such as `Admin.Cmdr:RegisterCommandsIn`, now logs a deprecation
  warning. Call it through `Admin.Cmdr.Registry` instead.
- `DefaultCommands = true` now also registers Cmdr's `ban`, `unban` and `exit`.
  They need `MinimumRank` unless `Commands` names them.
- `Data.SaveNow` now confirms only a save that read the data after the call.
  Code that relied on an earlier save landing first now waits for its own,
  within the same timeout.
- Code that matches every `Data.Edit` or `Data.Reset` outcome should expect
  `refused` once a scope has a `Validate` check.

### Added

- `Twill.Async` gives yielding work an answer every time.
  - `Timeout` stops a call at its deadline.
  - `All` runs several calls under one deadline.
  - `Retry` tries a failing call again with growing, randomised waits, and stops
    when its owner bag closes.
- `Twill.Pool` hands out copies of a part or model. Copies are cloned ahead of
  need and parked out of the world rather than reparented.
- `Twill.Config` reads experience configs without yielding. Every key has a
  declared default, which stands in until configs arrive or when a value of the
  wrong kind is delivered. It also offers `Observe`, per-player values and
  manual refreshing.
- `Twill.Shared` publishes messages, subscribes to topics and uses memory store
  hash maps within one per-server budget.
- `Twill.Teleport` sends any number of players in calls of 50. It can reserve
  one server for the whole group and bring parties along. Data travels through a
  memory store behind a signed ticket, never through the client.
- `Twill.Board` shows an ordered data store leaderboard from a cache. It gathers
  changes to an entry into one write, writes within the ordered write budget,
  and writes what is left on shutdown.
- `Validate` on `Data.Configure` and on each branch refuses to save data that
  fails your check. The last good data stays stored.
- `Validate` on `Store.New`, and `Store:Check`, which runs the same check
  without writing.
- The `refused` outcome for `Data.Edit` and `Data.Reset`.
- An `owner` argument on `Tree.Build`, which destroys the tree and its events
  when the owner closes.

### Changed

- The bundled Cmdr is v1.13.0. See the [upstream release
  notes](https://github.com/evaera/Cmdr/releases/tag/v1.13.0).
- `Store` merges ordinary saves asked for while another save still waits to read
  the key, so a burst of saves costs one write.
- When shutdown begins, `Store` calls that are already retrying stop at the
  closing limit of two attempts.
- `Store` sends its release requests and listens for them through `Shared`, so
  they count against the same budget as the game's own messages.
- `Data.Edit`, `Data.Reset`, and edits queued from another server now try the
  change on a copy first when the scope has a `Validate` check. A refused change
  leaves the live data untouched.
- A `Navigation` agent is destroyed when its model is destroyed.

### Fixed

- The timeout on `Data.SaveNow` did not cover the save itself, so a slow write
  held the caller well past it. The wait now ends at the timeout.
- `Data.SaveNow` could confirm a save that was already under way before the
  call, and that save might not hold the change.
- Mail on a key written by ProfileStore ignored that format's counter of letters
  sent. After every letter was read, new letters could reuse old numbers.
- A `Navigation` agent whose model was destroyed without destroying the agent
  was never released.
- A `Navigation` agent for a player's own character took over network ownership
  of every part added to that character later, such as a tool.

## [1.9.0] - 2026-09-24

Replicated state of any realistic size now arrives, player data survives the
migrations and departures that used to damage it, and a purchase is never
answered as granted before it is saved.

### Migration

- Migrations no longer run for a player with no saved data. If a migration step
  also set up a value that new players need, put that value in `Template`.
- `Remote:Connect`, `Remote:Once` and `Remote:Wait` never received anything on
  the server. Serve the remote with `Net.Handle` instead.
- A whole number token given a fraction now throws. Round the value first, or
  declare a fractional token such as `NumberF32`.
- A `Navigation.Failed` handler that matches every reason should expect
  `faulted`.

### Added

- `Keep.Fresh` reports whether a key held nothing before the handle took it.
- `Store.AwaitReach` waits until the reach probe has answered.
- `Remote:Fire` and `Remote:FireClient` return whether the call was written.
- `Navigation` fails an agent with `faulted` when its `Move` or `Jump` raises.
  Every other agent keeps moving.
- `Signal:Fire` refuses to fire from inside its own listeners past 50 levels
  deep, with an error that names the cause.
- `Error.Install` warns when its webhook points at Discord, which refuses
  requests from Roblox game servers.
- `Data` runs on stand-in stores in a Studio session that cannot reach storage,
  and says so once.

### Changed

- `Types.Any` bounds depend on the direction a value travels.
  - What a client sends keeps the old bounds.
  - What the server sends may be 64 levels deep, hold 1048576 parts and 65535
    entries per table, and carry 1 MB per string.
- `Replication` sends each key as its own call. `GetStats().Messages` counts key
  updates sent, the same as `Keys`.
- The whole number tokens of `Net.Types` refuse a fraction at the sender instead
  of truncating it.
- `Remote:Connect`, `Remote:Once` and `Remote:Wait` throw on the server.
- `Remote:Ask` waits for the remote to be numbered, within its timeout, instead
  of returning nothing at once.
- `Data` ends a player's sessions when their player bag closes. Under
  `Lifecycle`, that is after the last `OnPlayerRemoving`.
- A whole-scope `Data.Reset` keeps every field whose name begins with `__twill`.
- A call that could not be written is reported at most once every five seconds
  per remote, with a count.
- `Scope.Player` for a player who has already left returns a bag that closes a
  moment later, instead of one that never closes.
- `Chance` weighs its entries in the order they were added.

### Fixed

- A player's first view of replicated state travelled as one call holding every
  key.
  - Past 4096 parts that call could not be written, so the client never received
    it. Every later change for that player was then ignored for the rest of the
    session.
  - A change that could not be written also moved the server's record of what
    the player held. The next change was then measured against something the
    player never received.
- `Replication.SetFor` and the other per-player writers did nothing when called
  from a `PlayerAdded` listener that ran before the module's own.
- A new player's template ran through every migration, as if it were data saved
  at version 1. A step that read a field missing from the template failed, and
  the player was kicked.
- A migration that raised left behind the data it had half converted, and the
  session saved it on the way out. The next load ran the earlier steps a second
  time.
- A redelivered receipt whose first save was never confirmed was answered
  `PurchaseGranted` without being saved.
- A last save that failed left the key unable to try again.
  - The key was not released on request, and nothing was saved for it on
    shutdown.
  - Shutdown also counted a last save already in flight as finished.
- A session opened by a write that storage refused, such as data that could not
  be packed, was handed out as though it held the key.
- A player who left while their data or a branch was loading kept an open
  session and a bag that nothing closed. Emptied branch records were never
  removed.
- A weighted draw from a committed round could land on a different entry when
  replayed on another server, because entries were weighed in hash order.
- `Schema` raised on a rule whose bound was not a number.
- `Loop.After` kept its entry in the bag after it ran, so the framework bag grew
  with every call that named no owner.
- A `Watch` callback that raised stopped every later member from being
  announced.
- A store and its stand-in with the same name displaced each other's handles.
- The console wrote text containing a quote as JSON it could not read back, and
  gave no reason for the `unsupported` outcome.
- The `Net` reference claimed a value near its string ceiling could not travel.
  A single call past 60 KB travels as a message of its own.

## [1.8.0] - 2026-09-02

Player data now runs on Twill's own store instead of a bundled package, and the
console can read a key's history and name the server that holds it.

### Migration

- Nothing changes for `Data`. Its API, its behaviour and the format of what it
  stores are unchanged.
- Tokens issued before this release read as `forged`. Reissue any that are still
  in circulation.

### Added

- `Twill.Store`, the module `Data` is built on. It holds a DataStore key for one
  server at a time, saves it while it is held, and releases it on the way out.
  Use it directly for keys that are not player data.
- `Data.Inspect` reports who holds a scope, how many sessions its key has had,
  and when it was last written.
- `Data.Versions` walks back through what a scope held before, newest first.
- `playerdata status` names the server holding each scope and reports what
  storage is doing.
- `playerdata versions` reads up to five earlier versions of a scope.
- `Store.OnTrouble`, `Store.OnStrained` and `Store.OnOverwrite` report storage
  failing, failing repeatedly, and finding a key it cannot read.

### Changed

- A key written by ProfileStore still reads. Its format is recognised and raised
  to the current one on the first save.
- Autosave runs every 180 seconds instead of every 300, and is set per store
  rather than for every store at once.
- `Token` produces standard HMAC-SHA256.
  - The bundled library byte-swaps a digest that is already in the right order
    unless told not to.
  - Every tag Twill produced before this release was therefore a keyed hash, but
    not HMAC.

### Removed

- The bundled ProfileStore package. `Data` keeps the same public API.

### Fixed

- A write that storage refused reported success.
  - With packing enabled, a failure to pack took exactly this path: nothing was
    stored, `LastSaved` was updated, and `OnAfterSave` fired.
  - It affected saving, writing back a read-only key, and sending a change.
- Nothing was saved on shutdown. The closing handler wrote to the frozen module
  table on its first line and raised there.
- Taking a key this server already held left the earlier handle looking alive.
  That handle accepted writes that could never be stored, and said nothing until
  the server closed.
- Shutdown waited for every write with no limit.
  - Each write kept its full four attempts, with backoff climbing to 30 seconds.
  - Keys later in the queue could not reach storage before the platform closed
    the server.
- A save already in flight when a session ended reported that another server had
  taken the key, when this server had released it.
- Forgetting a key left this server's handle alive, and its next save wrote the
  key back.
- A public signal fired from inside a storage transform, where a listener that
  yields breaks the write.
- An unreadable key was retried for the full two minutes instead of being given
  up at once.
- Values captured inside a transform were read afterwards without accounting for
  the transform running more than once.
- `Twill.Random` raised on every draw from a committed round, so every auditable
  roll failed. The bundled cryptography library had changed its argument order,
  and the caller had not been updated.

## [1.7.4] - 2026-08-28

Unions carry every value they accept, and malformed or hostile payloads cost
nothing.

### Changed

- A `Net.Union` member of a kind that no sent value can be recognised as is
  refused at the declaration. It no longer compiles and fails at the first send.
  This covers `Types.Any`, `Types.Nil` and `Types.Static`, which a union could
  not carry before either.
- `Twill.Admin`'s shared configuration type names `TwillCommands`, which the
  server half has accepted since 1.7.0.
- Two module descriptions now match what the code does.
  - `Navigation` claimed to route a goal to the nearest place an agent can
    stand. It has never done so: it refuses a goal that is too far off.
  - `Net.List` was described as reporting what a client may send. It reports
    what has been declared.

### Fixed

- A `Net.Union` picked its member from the value it was handed. Where two
  members could not be told apart by that value, it picked one and lost the
  rest.
  - A union of a map and an array sent every table as an array, so a map arrived
    empty.
  - `Union(NumberVarU, NumberF32)` truncated a fraction, and its signed twin
    turned 1.5 into -2.
  - `Union(Color3, Color3F32)` quantised to eight bits, because the narrower
    member was tried first.

  Members that share a runtime shape are now told apart by the widest of them. A
  union with no such member is refused at the declaration.
- Ten datatypes could be declared inside a `Net.Union` but never carried by one:
  `UDim`, `UDim2`, `Rect`, `Region3`, `NumberRange`, `TweenInfo`, `DateTime`,
  `BrickColor`, `NumberSequence` and `ColorSequence`. Each is now recognised.
- Reading an unknown name from the root table reported a missing `Packages`
  folder instead of the name that was asked for, whenever that folder was not
  there to look in.
- A colour crossing through a channel no screen can show returned `nan` for the
  whole colour. The colour space the crossing runs through has no answer for a
  channel below zero; the result is now a valid colour.
- `Tween` refused a time and a delay that were not finite, but accepted a rate
  and a repeat count that were not. All four follow the same rule now.
- `Data.LoadBranch` was the only branch function that did not name what it
  expects when handed something that is not a player or a branch name.

### Security

- `Compress.Serializer` built a table for a count found in the stream before
  weighing that count against the bytes that came with it. Five bytes could ask
  for 90 MB. A count is now weighed first, so a malformed payload returns `nil`
  instead of allocating the memory it named.
- A `Replication` key's guard covered `Set` and `Mutate` but not `SetPath`,
  `SetPathFor`, `Increment` or `IncrementFor`, so half the ways to write a
  guarded key bypassed it. Every write now answers to the guard. A field written
  into a guarded key is tried on a copy first, so a refusal leaves nothing
  behind.
- The metering that decides whether a message is worth opening weighed only the
  payload, never the instances travelling beside it. A caller could carry any
  number of instances for almost nothing. Both are now charged.

## [1.7.3] - 2026-08-27

Four places where the wrong thing happened silently now fail visibly or not at
all.

### Fixed

- Data stored at a version newer than the server supports had its version marked
  back down to that server's version.
  - Returning to a newer server then ran every migration in between a second
    time.
  - A rollback lasting an hour was enough to double a currency for every player
    who logged in during it.

  A version the server does not understand is now left exactly as it is, and
  reported once.
- A compressed payload whose bytes changed in place could raise from inside
  `Compress.Decode`. That function is documented never to throw, and its callers
  hold no `pcall`. A stream that cannot be followed is now dropped whole and
  read back as nothing.
- `NumberVarU` and `NumberVarI` accepted values wider than a varint carries, and
  `NumberVarU` accepted negative ones. The write succeeded, the receiver failed,
  and the call vanished without the sender seeing anything.
  - Both now refuse at the sender, the way fixed-width numbers have since 1.7.1.
  - `NumberVarU` carries 0 to 34359738367, and `NumberVarI` carries -17179869184
    to 17179869183.
- A tween whose target was destroyed stopped without saying why. `Stopped` now
  reports `gone` for a destroyed target, as it already did for one reparented
  away.

## [1.7.2] - 2026-08-24

Compression is Twill's own code end to end, and no stream is read past its end.

### Changed

- `Compress` no longer relies on the bundled BytePress package.
  - Its serializer and entropy coder are now Twill modules,
    `Compress.Serializer` and `Compress.Lzw`.
  - `Encode`, `Decode` and the byte format are unchanged, so anything already
    stored still reads back.

### Removed

- The bundled BytePress package.

### Fixed

- A colour channel is rounded to its nearest 8-bit step instead of floored,
  which halves the largest error a stored `Color3` can carry.
- The entropy coder clears and rebuilds its dictionary once it fills. A long
  payload whose repetition shifts partway through keeps compressing, instead of
  being encoded against a frozen table.

### Security

- Decoding a malformed or hostile payload could read past the bytes it was
  given. A truncated, overly deep or unknown stream now returns `nil`, including
  one crafted to drive the reader into unbounded recursion.

## [1.7.1] - 2026-08-24

A fixed-width number is checked before it is written to the wire.

### Changed

- The last refusal messages with a `Twill.Net: ` prefix, in the codec and the
  frame reader, now follow the shape that 1.7.0 introduced.

### Fixed

- A `Net.Union` that named a fixed-width number among its members compiled, but
  threw the first time it carried a number, because only the widest numeric
  kinds were mapped back from a value. Every numeric kind is now reachable,
  widest first, so `Union(NumberU8, NumberF64)` keeps its double instead of
  narrowing it.

### Security

- A fixed-width integer given a value outside its range was written wrapped
  instead of refused.
  - A client sending 256 for a byte arrived as 0.
  - It passed a validator that would have rejected 256, because the wrap
    happened before any `Validate` or `Schema` hook saw the value.

  Both the single-value path and the array path now refuse an out-of-range
  value.

## [1.7.0] - 2026-08-24

Twill has its own tweening module, with one shared loop behind every moving
value.

### Added

- `Twill.Tween` moves properties, attributes, a model's pivot or scale, and
  plain table fields.
  - Every tween in the game shares one connection, which exists only while
    something is playing.
  - A destination given as an array of two or three values curves through
    control points.
  - `Color3` values cross through Oklab, so blue moving to yellow passes through
    green rather than grey.
- `Tween.new` builds a tween and leaves it standing. `Tween.Play` builds it,
  plays it and cleans it up. Both take a bag as their last argument, so leaving
  a place cannot leave a tween behind.
- `Tween.Active` reports how many tweens are playing across the game, and
  `Tween.Is` tells a tween apart from any other table.
- Starting a tween takes over every property it moves, so two tweens never fight
  over one field.
- Tweening an `Instance` on a server is refused unless `AllowServer` is passed,
  because every frame of it replicates to every client.
- A tween whose write fails stops and reports `faulted` through `Stopped`. Every
  other tween on the loop keeps running.
- `Twill.Tween` is part of the root table's type, so it autocompletes like the
  other modules.

### Changed

- Refusal messages in every module follow one shape: no trailing full stop, no
  bracketed module prefix, and the function named as `Module.Function`.
  - `Data`, `Token`, `Admin` and `Authorization` dropped a `Twill.` prefix that
    six other server modules never carried.
  - `Net.Codec` dropped a `Twill.Net:` prefix that its `where` argument already
    covered.
- `Scope`, `BigNumber`, `Format`, `Replication`, `Data`, `Random`,
  `Monetization` and `Leaderstats` refuse arguments of the wrong type instead of
  carrying on. `Scope.Player`, given something that is not a player, used to
  return the wrong bag.
- `Net.OnReady` types its bag as `Scope.Bag?` instead of `any`.

## [1.6.1] - 2026-08-20

The codec stops doing work twice and allocates less on the path that carries the
most traffic.

### Changed

- `Net.Any` no longer builds a path string for every key of every table it
  writes. The path is composed only when an error is raised, once per container.
  `Replication` sends its patches through `Any`, so this is the busiest path.
- An error that names a numeric key in a dictionary shows the key: `value[7]`
  instead of `value[?]`.
- An array of fixed-width numbers checks the buffer's capacity once for the
  whole run, instead of once more for every element. A 2000-element array costs
  2000 fewer bounds checks in each direction, and the single check still covers
  the whole run before any byte is touched.
- Packing and unpacking a `CFrameRot` no longer allocates tables.
- `Any` no longer allocates a 12-element table for every `CFrame` it writes.

## [1.6.0] - 2026-08-20

Signals are Twill's own, and no thread waiting on one is left behind.

### Migration

The names you already use are unchanged: `new`, `wrap`, `Connect`, `Once`,
`Wait`, `Fire`, `DisconnectAll`, `Destroy`, and the
`Signal.Signal<(value: any) -> ()>` type. The immediate-mode variants are gone.
Replace them as follows.

| Before | After |
| --- | --- |
| `signal:ConnectNow(f)` | `signal:Connect(f)` |
| `signal:OnceNow(f)` | `signal:Once(f)` |
| `signal:WaitNow()` | `signal:Wait()` |
| `signal:FireNow(...)` | `signal:Fire(...)` |
| `signal:DisconnectAllNow()` | `signal:DisconnectAll()` |
| `signal:DestroyNow()` | `signal:Destroy()` |
| `connection:DisconnectNow()` | `connection:Disconnect()` |
| `connection:ReconnectNow()` | `connection:Reconnect()` |
| `connection:Destroy()` | `connection:Disconnect()` |
| `signal:GetConnections()` | `signal:Count()` |
| `signal:CancelAllMutations()` | Remove the call |

### Added

- `Twill.Signal`, which replaces the bundled signal library. Each listener runs
  inside its own `xpcall`, so one that throws is reported with its own traceback
  and the rest still run.
- `Destroy` and `DisconnectAll` wake every thread parked in `Wait` and pass it
  nothing. A wait can no longer outlive the signal it waits on.
- `signal:Wait(timeout)` gives up after a number of seconds. A wait that fires
  first cancels its timeout, so it is never woken twice.
- `signal:Count`, `signal:IsEmpty`, `signal:IsDestroyed` and `Signal.Is`.
  `Count` lets a test assert that no listener outlived its owner.
- `connection:Reconnect` reattaches a disconnected listener without allocating a
  new one.

### Changed

- Connecting, disconnecting and firing during a firing follow the engine's own
  rules.
  - A listener connected mid-fire waits for the next firing.
  - A listener disconnected mid-fire is not called again.
  - Firing from inside a listener runs immediately.
- `Twill.Signal` is a Twill module rather than a bundled package, so it carries
  Twill's stability promise. No third-party package is reachable from the root
  table any more.
- A destroyed signal keeps its methods and raises an error that names what
  happened, instead of `attempt to index nil`.
- A pooled dispatch thread cancelled from outside is checked before it is
  reused.
- Firing one listener 20000 times takes 7.6 ms instead of 14.0 ms. Firing 100
  listeners 200 times takes 2.0 ms instead of 0.9 ms, the cost of the
  per-listener `xpcall`.

### Removed

- The immediate-mode variants listed under Migration.
- `ReplicatedStorage.Twill.Packages.Signal`.

## [1.5.0] - 2026-08-20

Cleanup is Twill's own, and it finishes even when one step fails.

### Migration

Rename the type. Everything else keeps its name.

```diff
-function MyService.OnPlayerReady(player, data, trove: Scope.Trove)
+function MyService.OnPlayerReady(player, data, bag: Scope.Bag)
```

`Add`, `Connect`, `Extend`, `Remove`, `Clean` and `Destroy` are unchanged. Code
that uses only those needs no edit.

| Before | After |
| --- | --- |
| `bag:AttachToInstance(part)` | `bag:AttachTo(part)` |
| `bag:Pop(x)` | `bag:Release(x)` |
| `bag:Construct(Class, ...)` | `bag:Add(Class.new(...))` |
| `bag:WrapClean()` | `function() bag:Destroy() end` |
| `bag:BindToRenderStep(n, p, f)` | `bag:Bind(n, p, f)` |
| `bag:AddPromise(p)` | `bag:Add(p, "cancel")` |
| `Twill.Trove.new()` | `Twill.Bag.new()` |

Cleanup now runs newest first. Two entries that depend on each other are closed
in the order that keeps the dependency alive. Code that relied on the old
forward order relied on behaviour that was never documented.

### Added

- `Twill.Bag`, the cleanup container behind every bag `Scope` hands out.
  - Closing runs newest first, so nothing is torn down after the thing it
    depends on.
  - Each cleanup runs in its own `pcall`, so one that raises is reported and the
    rest still run.
  - Adding from inside a cleanup is allowed, and the addition closes in the same
    pass.
- Named entries. `bag:Add(tween, "Cancel", "aim")` closes whatever held that
  name before.
- `bag:Task`, `bag:Delay`, `bag:Bind`, `bag:Clone`, `bag:Release`, `bag:Get`,
  `bag:Count`, `bag:IsEmpty`, `bag:IsDestroyed`, `bag:Detach` and `Bag.Is`.
  `Count` and `IsEmpty` let a test assert that nothing leaked.

### Changed

- `Scope.Trove` is now `Scope.Bag`. The bags that `Scope`, `Watch`, `Loop`,
  `Navigation` and `OnPlayerReady` hand out are `Twill.Bag` values.
- `AttachToInstance` is now `AttachTo`. Attaching to an instance that is already
  outside the data model closes the bag at once instead of raising.
- Adding something that has no way to close raises at the `Add` call. Hold a
  promise, a tween or a sound by naming its closing method.
- `Pop` is now `Release`.

### Removed

- `Twill.Trove` from the root table, and
  `ReplicatedStorage.Twill.Packages.Trove`.
- `Construct`, `WrapClean`, `BindToRenderStep` and `AddPromise`. Each was
  already one line at the call site.

### Fixed

- A cleanup that raised escaped the loop.
  - Every entry behind it stayed held forever, and the bag's guard flag stayed
    raised, so the bag stopped cleaning anything.
  - Player bags are shared between systems, so one service's failing `Destroy`
    could stop every other service's teardown.
- A one-shot listener whose signal fired during the connect left a dead
  connection in the bag. The entry is now registered before the signal is
  connected.
- A thread that cancelled itself failed silently. The cancellation is now
  deferred.
- Closing takes time linear in the number of entries, even when entries are
  added during cleanup. Measured in Studio, 5000 entries take 0.54 ms, against
  9.9 ms for a rescanning design.

## [1.4.0] - 2026-08-20

Networking is Twill's own, and a corrupt call now costs only itself.

### Migration

Declarations are the only call sites that change.

```luau
-- before
local Packet = require("@game/ReplicatedStorage/Twill/Packages/Packet")
Net.Declare("BuyItem", { Packet.String }, { Packet.Boolean8 })

-- after
Net.Declare("BuyItem", { Net.Types.String(32) }, { Net.Types.Boolean })
```

`Handle`, `IsHandled`, `Get` and `List` are unchanged. A client that waited on
`remote.Id` now waits on `Net.OnReady`, or on nothing at all, because a call
made before numbering arrives is held instead of lost.

### Added

- A built-in wire format under `Twill.Net`. Every call carries the length of its
  own body, so a corrupt or refused call is skipped, and every call behind it in
  the same message still arrives.
- `Net.Types`, the catalogue a remote is declared with.
  - Integer and float widths, including variable-length whole numbers and a
    correct half float.
  - Three CFrame precisions.
  - Arrays, structs, maps, optionals, closed unions, enums and constants.
  - `Types.Any`, for a payload nobody can declare.
- `Net.DeclareUnreliable`, which has no `response` parameter, so a reply cannot
  be attached to a remote that may drop calls. An oversized unreliable call is
  dropped with a message that names the remote.
- `Net.IsReady`, `Net.OnReady` and `Net.AwaitReady`. A call made before the
  server's numbering reaches a client is held and sent once it arrives.
- `remote:Ask`, which always returns: with the answer, with the `Reject`, or
  with nothing when the wait runs out. A handler that never returns is answered
  after a deadline.
- `remote:Connect`, `Once` and `Wait`, and the `FireClients` and `FireAllExcept`
  methods. Listeners run from a copy of the list, so disconnecting one from
  inside another is safe.
- A byte budget per player, weighed before any of their calls are opened, so
  batching many calls into one message costs what those calls weigh.

### Changed

- Remotes are declared with `Net.Types` instead of the bundled Packet library's
  types.
- `Types.Player` is refused in an argument list. The caller already arrives as
  the handler's first argument, and a player named on the wire is one the sender
  chose.
- Metering runs in two stages. The bytes of a whole message are weighed before
  it is opened, and each call is metered by name before its arguments are
  decoded, so a refused call is never decoded.
- Metering creates a player's standing the moment it is needed. This closes the
  window in which a joining player was not metered.
- `Net.List` reports each remote's number alongside its signature.
- `Replication` waits on `Net.OnReady` before asking for its first snapshot,
  instead of polling for up to 30 seconds.

### Removed

- `Twill.Packet` from the root table, and
  `ReplicatedStorage.Twill.Packages.Packet`.

### Fixed

- Text and buffers longer than 255 bytes wrapped their length prefix and
  corrupted everything after them. A value past the ceiling its field declares
  is now refused at the sender, naming the field.
- Half floats now round-trip very small values, which used to become zero or
  garbage, both infinities, and NaN.
- A CFrame that scales, skews or mirrors is refused by the compact rotation
  types instead of being silently flattened. `Types.CFrame` keeps all twelve
  components.
- A constant outside a declared set is refused when sent, instead of decoding as
  `nil` on arrival.
- An instance reference decodes to `nil` when the engine delivers nothing, which
  is legal for anything streamed out, instead of producing an intermittent
  error.

### Security

- A union tag naming a member the union was not declared with is refused,
  instead of selecting an arbitrary decoder.
- A response number arriving from a peer can no longer resume an unrelated
  thread. It is looked up only in the table of the side that issued it.

## [1.3.1] - 2026-08-19

The console no longer rounds big numbers when it writes them.

### Added

- The `big:` prefix on `playerdata set`, which writes a big number of any size.
  - Unmarked digits are promoted to a big number only when an ordinary number
    cannot hold them exactly.
  - `9007199254740992` stays ordinary, and `9007199254740993` does not.
- A refusal for a `big:` value that is not whole digits, instead of storing the
  text `big:whatever`.

### Changed

- The console shows a big number as `big:` followed by every digit, instead of
  shortening it. The value shown can now be typed back in.

### Fixed

- `playerdata set` turned a big number into an ordinary one. Every value typed
  into the console was read as JSON, which has no integers past what a double
  holds.
  - `123456789012345678901234567890` was stored as `1.2345678901234568e+29`.
  - `9007199254740993` was stored as `9007199254740992`, with no warning.
  - A field holding a
    [`BigNumber`](https://andrian-syh.github.io/rblx-twill/reference/bignumber/)
    is a table of limbs, so overwriting it with an ordinary number broke the
    game's own arithmetic on that field.

## [1.3.0] - 2026-08-16

Seven console commands arrive, with a setting to turn them off.

### Added

- Three commands that report state only Twill can see.
  - `twill` names the services that booted and their order, every declared
    remote and whether anything serves it, whether player data is configured,
    and what replication holds and has sent.
  - `loglevel` reads or changes the log level on a running server, without
    republishing the place.
  - `repl` reads replicated state, and can freeze, unfreeze or throttle a key.
- Four commands that act on a player.
  - `rank` reads a rank or overrides it for the session. It refuses to change
    the caller's own rank, to touch anyone at the caller's rank or above, or to
    grant a rank at or above it.
  - `pass` checks whether a player owns a game pass, and clears the cached
    answer when ownership changed out of view.
  - `saveall` asks every open data session on the server to write.
  - `verifyroll` checks a revealed seed against the commitment published before
    a draw, so a disputed roll can be settled without either side trusting the
    other.
- `TwillCommands` on `Admin.Configure`, in the same three shapes as
  `DefaultCommands`. A command left out is never registered and never reaches
  `ReplicatedStorage`, so it is absent from the client.
- `Twill.Admin.Arguments`, which builds the arguments a command offers once its
  action is chosen. It lives in `ReplicatedStorage` because Cmdr runs a
  command's definition on the client as well as the server.
- `Log.GetLevel` and `Data.IsConfigured`.

### Changed

- `playerdata get` prints an indented JSON block once a scope holds more than 40
  values, instead of cutting a flat list of dotted paths at 40 rows. Past 200
  values it asks for a path.
- Twill's own commands register when `Admin.Configure` runs, instead of when the
  module loads. A game that never configures the console no longer registers
  them. The refusal a caller sees is unchanged.

### Fixed

- A console field label longer than nine characters ran into its value with no
  gap.
- The header of `moderationServer` claimed it refused a moderator acting on an
  equal. It can compare ranks only for a target on the same server. The
  [troubleshooting
  reference](https://andrian-syh.github.io/rblx-twill/reference/troubleshooting/)
  already said so.

### Security

- `moderation` now runs its rank check before `unban`, as it already did before
  `kick` and `ban`. Previously anyone who could reach the console could lift a
  ban placed by someone ranked above them.

## [1.2.0] - 2026-08-14

`Replication.Subscribe` takes an owner, two defects are fixed, and every
module's documentation is rewritten.

### Added

- An `owner` argument on `Replication.Subscribe`, matching every other Twill
  function that opens a lasting connection. Without one, a subscription made for
  a player outlived them. Passing no owner behaves as before.

### Changed

- Every module header is rewritten: a description, a list of what the module
  does, and a note only where one is needed. Every function description is a
  sentence, and reasoning moved out of function bodies into the headers.
- The documentation describes what Twill is rather than who it is for.
  Installing is two folders with no build step and no package manager, and every
  require resolves against the DataModel.
- Three pages claimed Twill has no request path. That is true only of
  `Replication`: `Net.Declare` has accepted reply types since 1.0.0, and a
  remote that replies is metered, ranked and screened like any other.
- `Monetization` documents its bound of 50 remembered purchase ids, and how far
  that sits from where redelivery happens.
- `Lifecycle` documents the priority a service boots at when it sets none.
  `Services` explains what two services that need each other should do.

### Fixed

- `Lifecycle` announced the departure of a player whose arrival it never
  announced. A player who left while the player gate still held them reached no
  service, yet every service was told they were leaving. Their cleanup bag still
  closes, because it opened when they joined.
- `Schema` raised on an `"object"` rule with no fields, despite promising that a
  malformed rule fails the check and never throws. The error reached the
  arguments of every remote screened by `Net.Handle`.

## [1.1.0] - 2026-08-13

Two new modules, weighted draws and pathfinding, and `Random` rounds that both
can draw from.

### Added

- `Chance`, weighted draws where luck is an exponent per entry rather than a
  multiplier over the table.
  - One number shifts a whole table.
  - The odds shown to a player are computed from the table.
  - It accepts a `Random` round, so a weighted draw is as auditable as an even
    one.
- `Round:NextNumber`, the fraction a round draws from its own stream. It matches
  the method on an ordinary `Random`, so code drawing from one draws from a
  round unchanged.
- `Navigation`, pathfinding agents driven by one shared loop.
  - A budget bounds how many routes are worked out at once.
  - A route is recomputed when something blocks the part still ahead.
  - An agent gives up when it stops making progress, not when a timer runs out.
  - Movement is a function the agent calls, so humanoids, drones and anything
    else share one code path.

### Changed

- `WeightedRandom` became `Chance`, a Twill module that can reach `Random`.

### Removed

- The bundled `WeightedRandom` package.
- `Pool:GetItems` and the pool's public `Random` field. Neither had callers or
  appeared in the exported type. `GetWeights` and `GetProbabilities` already
  list a pool.
- The warning about mixing key types in one pool. Mixed keys are legal and
  harmless.

### Fixed

- A negative weight reported odds above one for every other entry.
- A luck factor at or below `-1` produced an infinite or undefined weight and
  returned the same entry forever.
- The luck formula existed in two places that could disagree.

## [1.0.0] - 2026-08-12

First release.

### Added

**Core**

- `Lifecycle`, service and controller discovery with a deterministic boot order,
  two boot phases, and a player pipeline gated on data being ready.
- `Net`, one shared declaration of every remote, served on the server with
  metering, rank gating, argument screening and a required refusal reply.
- `Replication`, server-to-client state with per-player diffing, batching,
  throttling, and no request path for a client to pull with.
- `Data`, player data on ProfileStore with templates, versioned migrations,
  branches, and cross-server writes that never overwrite a session they do not
  own.
- `Scope`, cleanup bags tied to a player, a character, or a character while
  alive.
- `Log`, scoped and level-filtered logging that attributes warnings to the
  nearest line outside the framework.

**Utilities**

- `Schema`, declarative validation that never throws.
- `Limit`, token buckets, per-player allowances and log throttling.
- `Loop`, intervals, delays and work spread across frames.
- `Watch`, instance sets followed by tag, by player or by parent.
- `Format`, numbers and durations rendered for players.
- `Serialize`, Roblox values in a shape a DataStore accepts, and detection of
  shapes that fail silently.
- `Compress`, large values made small and safe to send as text, never larger
  than the JSON they replace.
- `Tree`, instance trees described as data and built in one pass.
- `Error`, one listener for every unhandled script error.
- `BigNumber`, exact whole numbers with no ceiling, storable as plain data.

**Game systems**

- `Authorization`, ranks decided on the server and published as a read-only
  player attribute.
- `Admin`, an in-game console on Cmdr behind a rank gate, with moderation and
  player data commands.
- `Monetization`, developer products granted exactly once and confirmed saved
  before Roblox is told.
- `Leaderstats`, the player list bound to replicated state.
- `Filter`, player-written text made safe to show, failing closed.
- `Random`, cryptographic draws and provably fair rounds.
- `Token`, signed payloads that prove their own contents.

**Project**

- A documentation site covering every module, with signatures taken from the
  source and the side each member runs on marked.
- An automated test suite that runs on every playtest in Studio and never in
  production.

[Unreleased]: https://github.com/andrian-syh/rblx-twill/compare/v2.3.1...HEAD
[2.3.1]: https://github.com/andrian-syh/rblx-twill/compare/v2.3.0...v2.3.1
[2.3.0]: https://github.com/andrian-syh/rblx-twill/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/andrian-syh/rblx-twill/compare/v2.1.2...v2.2.0
[2.1.2]: https://github.com/andrian-syh/rblx-twill/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/andrian-syh/rblx-twill/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/andrian-syh/rblx-twill/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.10.0...v2.0.0
[1.10.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.7.4...v1.8.0
[1.7.4]: https://github.com/andrian-syh/rblx-twill/compare/v1.7.3...v1.7.4
[1.7.3]: https://github.com/andrian-syh/rblx-twill/compare/v1.7.2...v1.7.3
[1.7.2]: https://github.com/andrian-syh/rblx-twill/compare/v1.7.1...v1.7.2
[1.7.1]: https://github.com/andrian-syh/rblx-twill/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/andrian-syh/rblx-twill/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/andrian-syh/rblx-twill/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/andrian-syh/rblx-twill/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/andrian-syh/rblx-twill/releases/tag/v1.0.0
