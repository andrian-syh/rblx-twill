---
title: Issue redeemable codes
description: Hand out codes that prove their own contents, and make sure each one is spent once
---

Storing every promo code in a DataStore costs a read on every redemption
attempt, including invalid guesses. [`Token`](/reference/token/) flips that
model: each code carries its own signed payload, so validating a code touches no
storage. You still store which codes a player has already redeemed, because a
signature proves origin rather than prior use.

Prerequisites: [`Data`](/reference/data/) for recording spent codes per player
and [`Net`](/reference/net/) for rate-limited redemption requests.

## Install the secret

Configure `Token` once during `Init` using a secret stored in a server-only
module. The secret must be at least 32 characters long.

:::danger[Never generate the secret at boot]
Run `Twill.Random.Id(64)` once in the Studio command bar and paste the result
into a `ServerScriptService` module. Generating a secret at startup produces a
different key on every server and restart, which invalidates all issued codes.
:::

```luau title="ServerScriptService/Main"
local ServerScriptService = game:GetService("ServerScriptService")

local Twill = require("@game/ServerScriptService/Twill")

Twill.Token.Configure({
	Secret = require(ServerScriptService.Secrets).TokenSecret,
})
```

## Issue a code

```luau
local Twill = require("@game/ServerScriptService/Twill")

-- Audience is signed in, so a "promo" token is rejected by "invite".
local code = Twill.Token.Issue("promo", {
	Grant = "starter_pack",
	Coins = 500,
}, 7 * 86400)
```

Two properties follow from keeping the payload inside the code:

- **Signed, not encrypted.** Anyone holding the code can decode its payload.
  Include only values safe for players to read.
- **Compressed via [`Compress`](/reference/compress/).** Values like `Color3`
  encode lossily, so store ids and resolve exact assets on the server.

Omit the lifetime for codes that never expire, though giving an expiry keeps
old campaigns bounded.

## Redeem it once

Add a list of spent codes to your `Data.Configure` template first:

```luau
Template = {
	Coins = 0,
	RedeemedCodes = {},
}
```

Check `reason` before trusting the payload, then verify and record the code in
the player's profile:

```luau title="ServerScriptService/Services/CodeService"
local Twill = require("@game/ServerScriptService/Twill")

local REDEEMED_FIELD = "RedeemedCodes"

local function onRedeem(player: Player, code: string): (boolean, string)
	local payload, reason = Twill.Token.Read("promo", code)

	-- Check reason first; payload is trustworthy only when reason is nil.
	if reason then
		if reason == "expired" then
			return false, "that code has expired"
		end

		return false, "that is not a code"
	end

	local data = Twill.Data.Get(player)
	if not data then
		return false, "not ready"
	end

	local redeemed = data[REDEEMED_FIELD]

	if table.find(redeemed, code) then
		return false, "already redeemed"
	end

	table.insert(redeemed, code)
	data.Coins += payload.Coins

	return true, "redeemed"
end

Twill.Net.Handle(Remotes.Redeem, onRedeem, {
	-- One attempt every four seconds per player.
	Rate = 0.25,
	Schema = { { "string", 1, 400 } },
	Reject = function()
		return false, "slow down"
	end,
})
```

## What the reasons mean

`Token.Read` returns one of four reasons when a token is rejected:

| Reason | Say to the player | What it means |
| --- | --- | --- |
| `malformed` | "That is not a code." | Typo or truncated string. |
| `forged` | "That is not a code." | Signature mismatch; worth logging. |
| `expired` | "That code has expired." | Genuine token past its deadline. |
| `wrong audience` | "That is not a code." | Token minted for another feature. |

Return the same message for `forged` and `wrong audience` as for `malformed`,
and log those two on the server rather than telling the caller what failed.

## Per-player codes

Include the recipient's `UserId` in the payload to lock a code to one account
without storing a lookup table:

```luau
local Twill = require("@game/ServerScriptService/Twill")

local code = Twill.Token.Issue("invite", {
	For = player.UserId,
	Grant = "founder_badge",
}, 30 * 86400)
```

```luau
if payload.For ~= player.UserId then
	return false, "that code is not yours"
end
```

## When a DataStore is still the right answer

Tokens suit bulk codes checked frequently. A DataStore suits campaigns that need
individual code revocation, global redemption caps, or live reward tuning. A
signed token cannot be revoked without rotating the secret, which invalidates
every active token at once.

## Verify it works

1. Start Play Solo and mint a test code from the server command bar with
   `Twill.Token.Issue("promo", { Coins = 500 }, 60)`.
2. Call your redeem remote with that code and confirm `data.Coins` increases by
   `500` and the code appears in `data.RedeemedCodes`.
3. Redeem the same code a second time to confirm `"already redeemed"`, then
   change one character of the code to confirm `"that is not a code"`.
