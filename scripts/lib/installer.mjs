import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

export const FACTORY_ROOT = resolve(import.meta.dirname, '..', '..');

const LINE_MERGED = new Set(['.gitignore', '.gitattributes']);
const DEP_FIELDS = ['dependencies', 'devDependencies'];
// Codex and other agents read `.agents/skills/`; Claude Code reads only `.claude/skills/`.
const SKILL_SOURCE = '.agents/skills/';
const SKILL_MIRRORS = ['.claude/skills/'];
// Files earlier versions installed. A project decides itself when to delete its copies.
const RETIRED = [
  ...['ai-review', 'babysit', 'claude', 'pr-title'].map((name) => `.github/workflows/${name}.yml`),
  ...[SKILL_SOURCE, ...SKILL_MIRRORS].flatMap((dir) =>
    ['commit', 'open-pr', 'verify'].map((name) => `${dir}${name}/SKILL.md`),
  ),
];
const OWNER_PLACEHOLDER = '@OWNER';
const OWNER_FORMAT = /^[A-Za-z0-9-]+(\/[A-Za-z0-9._-]+)?$/;

export function listStacks() {
  return readdirSync(join(FACTORY_ROOT, 'stacks'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

function walk(dir, skipDirs = []) {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((rel) => !skipDirs.some((skip) => rel.startsWith(`${skip}/`)));
}

function unionLines(base, extra) {
  const lines = base.replace(/\n+$/, '').split('\n');
  const seen = new Set(lines);
  for (const line of extra.split('\n')) {
    if (line && !seen.has(line)) {
      lines.push(line);
      seen.add(line);
    }
  }
  return `${lines.join('\n')}\n`;
}

// Existing values win so an install never silently changes a project's choices.
function mergePackageJson(existing, incoming, fallbackName, conflicts) {
  const merged = { name: existing.name ?? fallbackName, ...incoming, ...existing };
  for (const field of ['scripts', 'engines', ...DEP_FIELDS]) {
    if (!incoming[field] && !existing[field]) continue;
    merged[field] = { ...incoming[field], ...existing[field] };
    if (!DEP_FIELDS.includes(field)) continue;
    for (const [dep, wanted] of Object.entries(incoming[field] ?? {})) {
      const kept = existing[field]?.[dep];
      if (kept && kept !== wanted) conflicts.push(`${dep}: kept ${kept}, factory wants ${wanted}`);
    }
  }
  return merged;
}

function combineLayers(rel, previous, content) {
  if (rel === 'package.json') {
    const [a, b] = [JSON.parse(previous), JSON.parse(content)];
    const combined = { ...a, ...b };
    for (const field of ['scripts', 'engines', ...DEP_FIELDS]) {
      if (a[field] || b[field]) combined[field] = { ...a[field], ...b[field] };
    }
    return JSON.stringify(combined);
  }
  return LINE_MERGED.has(basename(rel)) ? unionLines(previous, content) : content;
}

/** Later layers override earlier ones, except package.json and line-merged files, which combine. */
function planFiles(stack, hooks, includeStarter) {
  const stackDir = join(FACTORY_ROOT, 'stacks', stack);
  const layers = [
    { dir: join(FACTORY_ROOT, 'core'), skip: [] },
    { dir: stackDir, skip: ['starter', 'hooks'] },
    { dir: join(stackDir, 'hooks', hooks), skip: [] },
  ];
  if (includeStarter) layers.push({ dir: join(stackDir, 'starter'), skip: [] });

  const plan = new Map();
  for (const { dir, skip } of layers) {
    for (const rel of walk(dir, skip)) {
      const content = readFileSync(join(dir, rel), 'utf8');
      const previous = plan.get(rel);
      plan.set(rel, previous === undefined ? content : combineLayers(rel, previous, content));
    }
  }
  for (const [rel, content] of [...plan]) {
    if (!rel.startsWith(SKILL_SOURCE)) continue;
    for (const mirror of SKILL_MIRRORS) plan.set(mirror + rel.slice(SKILL_SOURCE.length), content);
  }
  return plan;
}

/** Reads the owner from a GitHub `origin` remote, so CODEOWNERS can be filled in without asking. */
export function detectOwner(targetDir) {
  const remote = spawnSync('git', ['remote', 'get-url', 'origin'], {
    cwd: targetDir,
    encoding: 'utf8',
  });
  return /github\.com[:/]([^/]+)\//.exec(remote.stdout ?? '')?.[1];
}

function normalizeOwner(owner) {
  if (owner === undefined) return undefined;
  const name = owner.replace(/^@/, '');
  if (!OWNER_FORMAT.test(name)) {
    throw new Error(
      `Invalid owner "${owner}". Use a GitHub user or org/team, e.g. octocat or acme/platform.`,
    );
  }
  return name;
}

export function listHooks(stack) {
  const dir = join(FACTORY_ROOT, 'stacks', stack, 'hooks');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

/** Keeps a project on Husky if it already uses it; two hook managers would fight over core.hooksPath. */
export function detectHooks(targetDir) {
  if (existsSync(join(targetDir, '.husky'))) return 'husky';
  const pkgPath = join(targetDir, 'package.json');
  if (!existsSync(pkgPath)) return 'lefthook';
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  return pkg.devDependencies?.husky || pkg.dependencies?.husky ? 'husky' : 'lefthook';
}

export function install({ target, stack, hooks, owner, force = false }) {
  if (!listStacks().includes(stack)) {
    throw new Error(`Unknown stack "${stack}". Available: ${listStacks().join(', ')}`);
  }
  const targetDir = resolve(target);
  const hookRunner = hooks ?? detectHooks(targetDir);
  if (!listHooks(stack).includes(hookRunner)) {
    throw new Error(`Unknown hooks "${hookRunner}". Available: ${listHooks(stack).join(', ')}`);
  }
  const explicitOwner = normalizeOwner(owner);
  mkdirSync(targetDir, { recursive: true });
  const ownerName = explicitOwner ?? detectOwner(targetDir);

  const result = {
    hooks: hookRunner,
    owner: ownerName,
    created: [],
    merged: [],
    overwritten: [],
    skipped: [],
    needsOwner: [],
    conflicts: [],
    retired: RETIRED.filter((rel) => existsSync(join(targetDir, rel))),
  };
  const plan = planFiles(stack, hookRunner, !existsSync(join(targetDir, 'src')));

  for (const [rel, template] of plan) {
    // A placeholder owner would make GitHub reject the whole CODEOWNERS file, so skip it instead.
    if (template.includes(OWNER_PLACEHOLDER) && ownerName === undefined) {
      result.needsOwner.push(rel);
      continue;
    }
    const content = template.replaceAll(OWNER_PLACEHOLDER, `@${ownerName}`);
    const dest = join(targetDir, rel);
    mkdirSync(dirname(dest), { recursive: true });

    if (!existsSync(dest)) {
      const fresh =
        rel === 'package.json'
          ? `${JSON.stringify(mergePackageJson({}, JSON.parse(content), basename(targetDir), []), null, 2)}\n`
          : content;
      writeFileSync(dest, fresh);
      result.created.push(rel);
    } else if (rel === 'package.json') {
      const existing = JSON.parse(readFileSync(dest, 'utf8'));
      const merged = mergePackageJson(
        existing,
        JSON.parse(content),
        basename(targetDir),
        result.conflicts,
      );
      writeFileSync(dest, `${JSON.stringify(merged, null, 2)}\n`);
      result.merged.push(rel);
    } else if (LINE_MERGED.has(basename(rel))) {
      writeFileSync(dest, unionLines(readFileSync(dest, 'utf8'), content));
      result.merged.push(rel);
    } else if (force) {
      writeFileSync(dest, content);
      result.overwritten.push(rel);
    } else {
      result.skipped.push(rel);
    }
  }

  const { version } = JSON.parse(readFileSync(join(FACTORY_ROOT, 'package.json'), 'utf8'));
  writeFileSync(
    join(targetDir, '.factory.json'),
    `${JSON.stringify({ factoryVersion: version, stack, hooks: hookRunner }, null, 2)}\n`,
  );
  return result;
}
