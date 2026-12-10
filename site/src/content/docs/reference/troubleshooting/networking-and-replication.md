---
title: Networking and replication troubleshooting
description: Remote declarations, handlers, rate limits, decoders, and replicated state issues
---

Errors and symptoms for [`Net`](/reference/net/) and
[`Replication`](/reference/replication/). See
[Troubleshooting](/reference/troubleshooting/) for all areas.

## Networking

**`'X' was already declared as (...) and cannot be redeclared as (...)`**

Two places declared the same remote with different types. Make them agree. This
refusal is what stops one caller from serialising through another's types.

**`Net.Get has no remote named 'X' yet`**

`Net.Get` ran before whatever declares that name. Declaring is idempotent, so
the usual fix is to declare it in a shared module both sides require.

**`'X' already has a handler`**

One handler per remote. `Net.IsHandled` lets a module check rather than claim
and be refused.

**`'X' replies to the caller, so it needs a Reject option`**

A remote that replies must say what a refused caller is told, otherwise a
refusal leaves them waiting forever.

**`Rate for 'X' must be above zero`**

Metering always applies. A rate of zero would refuse everything, so it is
rejected as a mistake.

**Calls are silently dropped, and the log says**
**`'P' is over the rate for 'X' (N call(s) refused)`**

The caller exceeded the remote's rate. Refusals are reported at most once every
few seconds per player and remote, with a count, so the log cannot become an
amplifier for the flood it is refusing.

**`'P' lacks the rank for 'X' (N call(s) refused)`**

`MinimumRank` refused them, before any of their allowance was spent.

**A refusal naming a field, such as**
**`'P' Stats.Coins should be a whole number for 'X'`**

The `Schema` rule for that argument did not match. The reason names the position
that failed.

**`validator for 'X' errored: ...`**

Your `Validate` threw. A test that cannot decide is read as a refusal, never as
consent.

**`handler for 'X' errored: ...`**

Your handler threw. A remote that replies answers with `Reject`; one that does
not drops the call. Either way the failure never reaches the calls behind it in
the same message.

**`refusal for 'X' errored: ...`**

Your `Reject` threw while answering a refused or failed question. The caller is
answered as refused, with nothing.

**`a listener for 'X' errored: ...`**

A function connected to the remote with `Connect` or `Once` threw. The other
listeners still run, and so do the calls behind it in the same message.

**`'X' was declared here but the server never declared it; its calls are held
and never sent`**

A name declared on this client that no server module had declared 30 seconds
after the client connected. Its calls are held, up to 64, and never reach the
wire. Usually a misspelling, or a shared remotes module the server never
requires. Every other remote keeps working.

**`'X' was called before the network was up more often than it holds`**

Calls made before the wire ids arrive are held and sent once they do, and that
hold has a ceiling. Reaching it means a client is calling a remote far ahead of
the network being ready.

**`a call was larger than one unreliable message carries, and was dropped`**

An unreliable remote was given more than fits in a single unreliable message.
There is no second chance for one of those, by definition. Send less, or declare
the remote reliable.

**`a call was larger than one outgoing message carries, and was dropped`**

A client call took more than 16 KB on its own. The server admits a client
message only up to its byte budget's burst, so the whole message would have been
refused. Send less per call, or split it across calls.

**`a number that is not finite`** or **`text that is not valid UTF-8`**

A client sent NaN, an infinity, or text with bytes that are not UTF-8, and the
server refused the call while reading it. From a client this is ordinarily
somebody probing the remote. A field that has to carry such a value is declared
with `Types.Unchecked`.

**`'X' is declared differently here than on the server, so its calls would be
misread; ...`**

The client and the server declared the same remote name with different types.
The client leaves that remote unsent rather than misread every call on it. Make
both sides require the same declaration.

**`'P' has more questions open than one player may for 'X'`**

A player had 16 questions open on the server at once, and the next was answered
with `Reject`. A handler that yields for long, or a client asking in a loop,
reaches it.

**`'P' is on the wrong channel for 'X'`**

A call arrived on the unreliable remote for a reliable declaration, or the other
way round. Twill's own clients never do this, so it is a modified client.

**`a call this side could not read`**

A call arrived that the declared types could not decode. The call is dropped and
the ones behind it in the same message still arrive. From a client this is
ordinarily somebody probing the remote; between your own two sides it means the
declarations have drifted apart.

**`a remote is listened to on a client; the server serves one with Net.Handle
...`**

`Remote:Connect`, `Once`, or `Wait` was called on the server. A server listener
would receive calls with no metering. Serve the remote with `Net.Handle`.

**`a call could not be written (N time(s)): ...`**

A value did not fit its declared type, and the call was dropped at the sender.
The rest of the message is unaffected. The reason names the field.

## Replication

**The client never receives anything**

The client announces itself the first time its half of the module is required.
If no client code ever requires `Twill.Replication`, the server has nothing to
send to. Requiring it once anywhere in your client boot is enough.

**`patch arrived for 'X' before its value did; ignored`**

A change arrived for a key this client has never held. Applying it would build a
value the server never published. In practice it means the readiness signal was
missed rather than a message being lost.

**`'X' could not be sent to Y (N time(s)); it goes again on its next write`**

The key's value could not be written to the wire: it holds something
[`Types.Any`](/reference/net/#typesany) cannot carry, such as a function, or it
is past the server to client bounds. The player keeps what they last received.
Every other key still arrives.

**A subscription never fires**

Check whether the key name contains a dot. The first dot separates the key from
the path, so a key called `"Player.Data"` is read as key `Player`, path `Data`,
and can never match.

**`path 'X' inside 'Y' is blocked by a non-table`**

A step along the path is held by something that cannot be descended into.
Nothing was written, and `SetPath` answered `false`.

**`'X.Y' is not a number`** or **`'X.Y' is not a number for P`**

`Increment`, or `IncrementFor` for player `P`, found something other than a
number at the path. A missing value is fine and counts from zero; a string is
not.

**`validator for 'X' refused a write`** or **`validator for 'X' errored: ...`**

The key's guard rejected the value, or threw and was read as a rejection.
Clearing a key is always allowed regardless.

**`OnChanged("Data")` fires constantly**

That is the behaviour when `Replicate` is configured: the view is rebuilt on an
interval. Network traffic is unaffected, because a message is only sent when
something moved. To hear real changes, subscribe from the client.

**A value read on the server does not match what the client has**

Something wrote into the value returned by `Get` or `GetFor`. Those hand back
the published value itself, not a copy. Publish through `Set`, `SetPath`, or
`Mutate` instead.
