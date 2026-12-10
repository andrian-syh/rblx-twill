---
title: Token
description: Short text that carries a payload and proves nobody edited it
---

```luau
local Token = require("@game/ServerScriptService/Twill/Token")
Token.Configure({ Secret = secretYouKeep })
local code = Token.Issue("promo", { Grant = "starter_pack" }, 7 * 86400)
local payload, reason = Token.Read("promo", code)
```

**Server only.** Requiring this from a client fails at the require.

## Purpose and limits

A token verifies its own contents, so bulk redeem codes can be checked without a
DataStore lookup, and payloads sent through untrusted channels return provably
unmodified.

Signing proves origin and integrity, not single use. A valid token stays valid
until it expires, so any one-time redemption still needs a record of spent
codes in [`Data`](/reference/data/), similar to how
[`Monetization`](/reference/monetization/) tracks purchase ids.

## Audiences

The audience is signed with the payload and checked on read, so a token minted
for one purpose is refused by every other. Pass the same non-empty string on
both sides, such as `"promo"`, `"invite"`, or `"transfer"`.

## Secrets and format

The signing secret protects every token.

- Keep it in `ServerScriptService`, never in `ReplicatedStorage`.
- Never send it to clients or logs.
- Generate it with [`Random.Id(64)`](/reference/random/#randomid).
- Rotating it invalidates every token issued under the previous secret.

A token is formatted as `body.tag`, where `tag` is the first 32 hexadecimal
characters of HMAC-SHA256 over `body`. Tags are compared in constant time.

## API

### `Token.Configure`

`[Server]`

Installs the secret used to sign and verify tokens.

```luau
function Token.Configure(config: Config)

export type Config = {
	Secret: string,
}
```

Call once during `Init`. Throws on a second call or when `Secret` is not a
string of at least 32 characters.

### `Token.IsConfigured`

`[Server]`

Reports whether a secret has been installed.

```luau
function Token.IsConfigured(): boolean
```

**Returns**

`boolean` - `true` once `Configure` has succeeded.

Use this to skip optional token features instead of failing on `Issue` or
`Read`.

### `Token.Issue`

`[Server]`

Mints a signed token carrying a payload.

```luau
function Token.Issue(audience: string, payload: any, lifetime: number?): string
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `audience` | `string` | Token purpose. Must match on `Read`. Non-empty. |
| `payload` | `any` | Any storable value carried inside the token. |
| `lifetime` | `number?` | Lifetime in seconds. Never expires when omitted. |

**Returns**

`string` - The signed token text.

Throws when called before `Configure`, on an empty audience, or on a non-number
lifetime.

The payload is signed, not encrypted, so anyone holding the token can read it.
Payloads travel through [`Compress`](/reference/compress/), which quantises
colours, narrows `CFrame` components to 32-bit floats, and drops functions and
cyclic tables to `nil`. Expiry is stored as `os.time() + lifetime` in whole
seconds.

### `Token.Read`

`[Server]`

Verifies a token and returns its payload or a refusal reason.

```luau
function Token.Read(audience: string, token: string): (any, Reason?)

export type Reason = "malformed" | "forged" | "expired" | "wrong audience"
```

**Parameters**

| Name | Type | Description |
| :--- | :--- | :--- |
| `audience` | `string` | Expected purpose for the token. |
| `token` | `string` | Token string to verify. |

**Returns**

`any` - The payload when `reason` is `nil`.

`Reason?` - Refusal reason, or `nil` when valid.

Throws when called before `Configure`. Check `reason` rather than the payload,
because `reason` is `nil` only when the token is authentic, unexpired, and
matches `audience`.

| Reason | Meaning |
| :--- | :--- |
| `malformed` | Not a valid token string, or decoded claims are not a table. |
| `forged` | The HMAC tag does not match. |
| `expired` | Genuine, but past its expiry timestamp. |
| `wrong audience` | Genuine, but minted for another audience. |

The tag is verified before decoding the payload, so forged tokens are never
parsed.

## Limits

| Limit | Value |
| :--- | ---: |
| Shortest secret | 32 characters |
| Tag | 32 hexadecimal characters |
| Expiry resolution | 1 second |
