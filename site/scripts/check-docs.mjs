import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(siteDir, '..');
const docsDir = path.join(siteDir, 'src', 'content', 'docs');

const CANONICAL_GROUPS = {
	Core: ['lifecycle', 'net', 'replication', 'data', 'store', 'scope', 'bag', 'signal', 'log'],
	Utilities: [
		'schema',
		'limit',
		'loop',
		'watch',
		'format',
		'serialize',
		'compress',
		'tree',
		'error',
		'bignumber',
		'chance',
		'tween',
		'async',
		'pool',
	],
	'Game systems': ['navigation', 'authorization', 'admin', 'monetization', 'leaderstats', 'filter', 'random', 'token'],
	'Cross-server': ['shared', 'config', 'teleport', 'board'],
	Kits: ['inventory', 'wallet', 'reward', 'trade'],
};

const BANNED_WORDS = new RegExp(
	'\\b(' +
		[
			'simply',
			'just',
			'easily',
			'quickly',
			'of course',
			'note that',
			'please note',
			'as you can see',
			'in order to',
			'at this time',
			'powerful',
			'robust',
			'elegant',
			'seamless',
			'blazing',
			'lightweight',
			'flexible',
			'intuitive',
			'comprehensive',
			'best in class',
			'might',
			'could potentially',
			'generally',
			'typically',
			'in most cases',
		].join('|') +
		')\\b',
	'gi',
);

const PROJECT_NON_MODULE_FILES = new Set([
	'reference/index.md',
	'reference/bundled-packages.md',
	'reference/platform-limits.md',
	'reference/glossary.md',
]);

const args = process.argv.slice(2);
const reportOnly = args.includes('--report');
const filterPrefix = args.find((a) => !a.startsWith('--')) ?? '';

function walk(dir) {
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(full));
		else if (entry.isFile() && /\.(md|mdx)$/.test(entry.name)) out.push(full);
	}
	return out.sort();
}

function splitSections(raw) {
	const text = raw.replace(/\r\n/g, '\n');
	const lines = text.split('\n');
	let idx = 0;
	if (lines[0] === '---') {
		idx = 1;
		while (idx < lines.length && lines[idx] !== '---') idx++;
		if (idx < lines.length) idx++;
	}
	return { allLines: lines, bodyLines: lines.slice(idx), bodyOffset: idx };
}

const errors = [];
function addError(file, line, rule, msg) {
	errors.push({ file, line, rule, msg });
}

for (const fullPath of walk(docsDir)) {
	const rel = path.relative(docsDir, fullPath).replace(/\\/g, '/');
	if (filterPrefix && !rel.startsWith(filterPrefix)) continue;

	const isNews = rel.startsWith('news/');
	const raw = fs.readFileSync(fullPath, 'utf8');
	const { bodyLines, bodyOffset } = splitSections(raw);

	// 1. Line-by-line body checks (skip news history for style polish except broken syntax)
	let inCode = false;
	for (let i = 0; i < bodyLines.length; i++) {
		const line = bodyLines[i];
		const lineNo = bodyOffset + i + 1;
		if (/^\s*```/.test(line)) {
			inCode = !inCode;
			continue;
		}
		if (inCode) continue;

		if (/\s+$/.test(line)) {
			addError(rel, lineNo, 'trailing-space', 'Trailing whitespace found');
		}
		if (!isNews && /[\u2014\u2013]/.test(line)) {
			addError(rel, lineNo, 'em-dash', 'Em dash or en dash in body text');
		}
		if (!isNews && /^:::(note|tip)\b/.test(line.trim())) {
			addError(rel, lineNo, 'banned-callout', `Callout "${line.trim()}" is banned; use prose`);
		}

		if (!isNews) {
			const stripped = line
				.replace(/`[^`]*`/g, 'code')
				.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
			let m;
			BANNED_WORDS.lastIndex = 0;
			while ((m = BANNED_WORDS.exec(stripped)) !== null) {
				addError(rel, lineNo, 'banned-word', `Avoid "${m[0]}"`);
			}

			const trimmed = line.trim();
			const exempt =
				trimmed.startsWith('|') ||
				trimmed.startsWith('import ') ||
				trimmed.startsWith('<') ||
				/\]\([^)]+\)/.test(trimmed) ||
				/https?:\/\//.test(trimmed);
			if (!exempt && line.length > 80) {
				addError(rel, lineNo, 'line-length', `Line length ${line.length} > 80`);
			}
		}
	}

	// 2. Sentence length (> 40 words) check on non-news prose
	if (!isNews) {
		const bodyText = bodyLines.join('\n').replace(/```[\s\S]*?```/g, '');
		for (const para of bodyText.split(/\n\s*\n/)) {
			const p = para.trim();
			if (!p || /^(#|\||-|\*|\d+\.|>|:::|import |<)/.test(p)) continue;
			for (const sent of p.split(/(?<=[.!?])\s+/)) {
				const words = sent.trim().split(/\s+/).filter(Boolean).length;
				if (words > 40) {
					addError(rel, 1, 'sentence-length', `Sentence has ${words} words (> 40): "${sent.slice(0, 60)}..."`);
				}
			}
		}
	}

	// 3. Server require sanity check inside fenced luau blocks (skip historical news)
	if (!isNews) {
		const codeMatches = [...raw.matchAll(/```luau[^\n]*\n([\s\S]*?)```/g)];
		for (const cm of codeMatches) {
			const block = cm[1];
			const looksServer =
				/(ServerScriptService|OnPlayerReady|Data\.Configure|SetPlayerGate|Monetization\.|Store\.New)/.test(block) &&
				!/require\("@game\/ReplicatedStorage\/Twill\/(Net|Replication|Authorization|Admin)"\)/.test(block);
			if (looksServer && /require\("@game\/ReplicatedStorage\/Twill"\)/.test(block)) {
				addError(rel, 1, 'server-require', 'Server example requires @game/ReplicatedStorage/Twill instead of ServerScriptService/Twill');
			}
		}
	}

	// 4. Reference module & kit skeleton check
	const isModuleRef =
		(rel.startsWith('reference/') &&
			!rel.startsWith('reference/troubleshooting') &&
			!PROJECT_NON_MODULE_FILES.has(rel)) ||
		rel.startsWith('kits/');
	if (isModuleRef) {
		const bodyNonEmpty = bodyLines.join('\n').trimStart();
		const openMatch = bodyNonEmpty.match(/^```luau[^\n]*\n([\s\S]*?)```/);
		if (!openMatch) {
			addError(rel, 1, 'ref-opening-code', 'Module reference must open immediately with a luau code block');
		} else {
			const openLines = openMatch[1].trimEnd().split('\n').length;
			if (openLines > 5) {
				addError(rel, 1, 'ref-opening-lines', `Opening code block has ${openLines} lines (max 5)`);
			}
		}
		if (!/^## API$/m.test(bodyNonEmpty)) {
			addError(rel, 1, 'ref-missing-api', 'Missing "## API" heading');
		}
		const h2s = [...bodyNonEmpty.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
		const concepts = h2s.filter((h) => h !== 'API' && h !== 'Limits');
		if (concepts.length > 4) {
			addError(rel, 1, 'ref-concept-count', `Has ${concepts.length} concept sections before API (max 4)`);
		}
		if (/^:::(caution|danger|note|tip)/m.test(bodyNonEmpty)) {
			addError(rel, 1, 'ref-callout', 'Reference pages must not contain callouts');
		}
		const memberCount = (bodyNonEmpty.match(/^### `/gm) || []).length;
		const apiSlice = bodyNonEmpty.split(/^## API$/m)[1] || '';
		if (memberCount >= 6 && !/^\| Member \| Side \| Returns \| Purpose \|/m.test(apiSlice)) {
			addError(rel, 1, 'ref-summary-table', `Has ${memberCount} API members (>= 6) without summary table`);
		}
	}
}

// 5. Taxonomy parity check across astro.config.mjs, README.md, reference/index.md
if (!filterPrefix) {
	const astro = fs.readFileSync(path.join(siteDir, 'astro.config.mjs'), 'utf8');
	const readme = fs.readFileSync(path.join(repoRoot, 'README.md'), 'utf8');
	const refIndex = fs.readFileSync(path.join(docsDir, 'reference', 'index.md'), 'utf8');

	for (const [group, slugs] of Object.entries(CANONICAL_GROUPS)) {
		const prefix = group === 'Kits' ? 'kits/' : 'reference/';
		for (const slug of slugs) {
			const fullSlug = prefix + slug;
			if (!astro.includes(`slug: '${fullSlug}'`)) {
				addError('astro.config.mjs', 1, 'taxonomy-parity', `Missing slug '${fullSlug}' in sidebar`);
			}
			const urlTail = `/${fullSlug}/`;
			if (!readme.includes(urlTail)) {
				addError('README.md', 1, 'taxonomy-parity', `Missing link ${urlTail} in Modules table`);
			}
			if (!refIndex.includes(`(${urlTail})`)) {
				addError('reference/index.md', 1, 'taxonomy-parity', `Missing link (${urlTail}) in Reference index`);
			}
		}
	}
}

const byRule = {};
for (const e of errors) {
	byRule[e.rule] = (byRule[e.rule] || 0) + 1;
}

if (errors.length === 0) {
	console.log('check-docs: PASS (0 issues)');
	process.exit(0);
}

console.log(`check-docs: ${errors.length} issue(s) across ${new Set(errors.map((e) => e.file)).size} file(s)`);
console.log('Summary by rule:', byRule);
for (const e of errors.slice(0, reportOnly ? 60 : 120)) {
	console.log(`  ${e.file}:${e.line} [${e.rule}] ${e.msg}`);
}
if (errors.length > (reportOnly ? 60 : 120)) {
	console.log(`  ... and ${errors.length - (reportOnly ? 60 : 120)} more`);
}
process.exit(reportOnly ? 0 : 1);
