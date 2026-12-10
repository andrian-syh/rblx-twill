# Documentation style

How every documentation page in this repository is structured and written. It
exists so that a reader who knows one page already knows where to look on the
next one.

The rules below adapt the Diataxis framework, the Google developer documentation
style guide, and WCAG 2.2 Level AA readability principles to Twill.

## Information architecture

The site sidebar follows five sections aligned with Diataxis quadrants:

| Section | Diataxis role | Covers |
| :--- | :--- | :--- |
| Getting Started | Tutorials | Introduction, installation, quick start |
| Guides | How-to guides | Task overview, core workflows, feature recipes |
| Reference | Reference | Modules (`Core`, `Utilities`, `Game systems`, `Cross-server`, `Kits`), `Project`, `Troubleshooting` |
| Weave | Reference and Explanation | Project layout architecture and 12 numbered rules |
| Explanation | Explanation | Design principles, runtime architecture, deep dives, testing |

Modules share one five-group taxonomy across `README.md`, `site/astro.config.mjs`,
and the module reference index:

| Group | Members |
| :--- | :--- |
| Core (9) | `Lifecycle`, `Net`, `Replication`, `Data`, `Store`, `Scope`, `Bag`, `Signal`, `Log` |
| Utilities (14) | `Schema`, `Limit`, `Loop`, `Watch`, `Format`, `Serialize`, `Compress`, `Tree`, `Error`, `BigNumber`, `Chance`, `Tween`, `Async`, `Pool` |
| Game systems (8) | `Navigation`, `Authorization`, `Admin`, `Monetization`, `Leaderstats`, `Filter`, `Random`, `Token` |
| Cross-server (4) | `Shared`, `Config`, `Teleport`, `Board` |
| Kits (4) | `Inventory`, `Wallet`, `Reward`, `Trade` |

## What a reference page is

A reference page describes the machinery. It states what a function takes, what
it returns, what it refuses, and what it costs. It does not teach a task and it
does not argue a position.

Three things belong somewhere else:

| Reader's question | Where it belongs |
| :--- | :--- |
| How do I get started? | Getting Started |
| How do I build feature X? | Guides |
| Why was it built this way? | Explanation |

If a sentence answers one of those, move it to its matching section and link to
it instead of repeating it on the reference page.

## Reference page skeleton

Every module and kit page uses these sections, in this order. Sections that have
no content are left out rather than filled.

```
---
title: <Module>
description: <One sentence. What the module does. No period on a fragment.>
---

<Opening code block: the shortest real use of the module, 5 lines or fewer.>

**Server only.** Requiring this from a client fails at the require.

## <Concept sections: zero to four>

## API

| Member | Side | Returns | Purpose |
| :--- | :--- | :--- | :--- |

### `Module.Function`

## Limits
```

**Opening code block.** Five lines or fewer, placed immediately as the first
block after frontmatter. Real names, not `foo`. Server-only modules place the
one-line `**Server only.** Requiring this from a client fails at the require.`
notice directly below the opening code block so the code comes first on every
page.

**Concept sections.** Zero to four of them. Link deep architectural essays out
to Explanation instead of expanding reference pages past four concepts.

**API summary table.** Any module with six or more public members opens `## API`
with a compact four-column summary table (`Member`, `Side`, `Returns`,
`Purpose`) before the individual `###` subsections.

**API entries.** One `###` heading per public function, in the order the module
declares them. Each entry carries, in this order:

1. Environment tags: `` `[Server]` `` and `` `[Client]` ``, joined by `|`.
2. One sentence saying what the function does.
3. The signature, in a `luau` block.
4. A **Parameters** table, when there are parameters.
5. A **Returns** line, when it returns something.
6. What it throws, when it throws.
7. At most two sentences of anything else that is true and load bearing.

**Limits.** Numbers a caller can hit: sizes, rates, ceilings, timeouts. A table,
not prose. Leave the section out when the module has none.

## Sentences

Aim for twenty five words. Split anything past forty.

Present tense, active voice, and the subject is the thing being described. Put
the conclusion or command first (inverted pyramid) so skimmers succeed on the
first sentence of each section.

| Instead of | Write |
| :--- | :--- |
| The value will be returned by the function | The function returns the value |
| It is recommended that you call Close | Call Close |
| This can be used to store data | This stores data |

Say what happens, not what could happen. `Decode` returns `nil` on a malformed
payload. State constraints directly: "The key must be 32 bytes" beats "be sure
to use a 32 byte key".

## Words and constructions to avoid

**Filler.** simply, just, easily, quickly, of course, note that, please note, as
you can see, in order to, at this time.

**Praise.** powerful, robust, elegant, seamless, blazing, lightweight, flexible,
intuitive, comprehensive, best in class. A reference page does not sell.

**Hedging.** might, could potentially, generally, typically, in most cases. If
behaviour is conditional, name the condition.

**Aphorism.** A sentence that sounds quotable usually informs poorly. Describe
mechanism directly.

**Version notes.** "Added in v2.1.0", "since v1.5.0", or hardcoded version
strings in guides and overviews. Version history belongs in `CHANGELOG.md` and
`news/`.

**The rule of three.** Three adjectives, three parallel clauses, or three items
where two would do.

**Second person plural.** "we", "our", "let's".

## Punctuation and formatting

**Spelling.** British spelling throughout (`behaviour`, `initialise`, `licence`,
`monetisation`, `serialise`).

**No em dashes and no double hyphens as punctuation.** Use a comma, a colon, a
semicolon, or two sentences. The `--` inside a Luau comment or doc tag is a
separator and is allowed. News post titles keep their published names.

**No emoji anywhere.**

**No bold for emphasis inside a paragraph.** Bold is for a label at the start
of a line, a UI element (`**Play**`), or a term at the point it is defined.

**Backticks** for every identifier, file name, and literal value.

**Tables** for anything with more than two parallel facts.

**One blank line** between blocks. No trailing whitespace.

**Line length** wraps at 80 characters in prose outside tables, fenced code
blocks, `import ` lines, and standalone URLs or Markdown links. Run
`npm run check:docs` in `site/` to enforce these rules.

## Visuals and accessibility

Use the `Diagram` component (`site/src/components/Diagram.astro`) with theme CSS
variables so diagrams render legibly in both dark and light themes at WCAG 2.2
AA contrast (at least 4.5:1 for text). Give every SVG a descriptive `aria-label`
and a concise caption below the frame.

## Examples

Every example compiles and uses valid runtime paths: `@game/ServerScriptService/Twill`
for server code and `@game/ReplicatedStorage/Twill` for client code. Shared
submodules like `ReplicatedStorage/Twill/Net` may be required by path when used
directly on a client or in shared declarations.

Use names a real caller uses (`player`, `keep`, `allowance`, `remote`), not
`myVariable`, `foo`, or `example1`.

## Accuracy

Every statement is checked against the module source (`temp/twill/source-code/sync`
or the `July` place plus `CHANGELOG.md`), not against memory of it. Update
documentation in the same change as code behaviour.

## Beyond reference pages

| Section | Shape | Opens with |
| :--- | :--- | :--- |
| Getting Started | Numbered steps in order | What the reader has at the end |
| Guides | One task, start to finish | The task and when it applies |
| Explanation | An architecture or rationale argument | The model or trade-off |
| News | One release (historical, immutable) | What changed and who it affects |

**Callouts.** Reference pages use none. Guides and Explanation may use
`:::caution` or `:::danger` only for data loss, money, security, or silent
corruption, placed directly before the risky step. `:::note` and `:::tip` are
banned everywhere; write plain prose instead.

**Links.** Use root-relative links with trailing slashes inside `site/` (such as
`/reference/net/`) so `starlight-links-validator` checks every target at build
time. Never break a Markdown link across lines; start it on its own line if it
would exceed 80 characters.
