// Every VITE_* the app reads must be passed by the deploy it ships through.
//
// Why: Vite inlines `import.meta.env.VITE_*` at build time and leaves it `undefined`
// when it is absent, so a new variable in the source builds, tests and lints green and
// then deploys an app with a missing URL or key (the same class as TD-137's peer
// resolution and TD-200's localhost bundle). The PR gate has the source; the deploy
// workflow is the only place that knows what production actually passes.
//
// Source of truth: src/**/*.{ts,tsx,js,jsx} for what is read,
// .github/workflows/azure-static-web-apps-*.yml for what is passed.
// Run: node scripts/check-deploy-env.mjs   (part of `npm run verify`)
/* global process, console */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const readFiles = (dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) readFiles(path, out);
    else out.push(path);
  }
  return out;
};

const used = new Map(); // name -> first file:line that reads it
for (const file of readFiles('src')) {
  if (!/\.(ts|tsx|js|jsx)$/.test(file)) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    // Every way Vite reads one: env.VITE_X, env['VITE_X'], env[`VITE_X`] and
    // const { VITE_X } = import.meta.env. A read the check cannot see is a hole.
    const names = [
      ...[...line.matchAll(/import\.meta\.env\.(VITE_[A-Z0-9_]+)/g)].map((m) => m[1]),
      ...[...line.matchAll(/import\.meta\.env\[\s*['"`](VITE_[A-Z0-9_]+)['"`]\s*\]/g)].map(
        (m) => m[1],
      ),
      ...[...line.matchAll(/\{[^}]*\}\s*=\s*import\.meta\.env\b/g)].flatMap((m) =>
        [...m[0].matchAll(/\b(VITE_[A-Z0-9_]+)\b/g)].map((n) => n[1]),
      ),
    ];
    for (const name of names) if (!used.has(name)) used.set(name, `${file}:${index + 1}`);
  });
}

const workflows = readdirSync('.github/workflows')
  .filter((name) => /^azure-static-web-apps-.*\.ya?ml$/.test(name))
  .map((name) => join('.github/workflows', name));
if (workflows.length === 0) {
  console.error(
    'check-deploy-env: no Azure Static Web Apps workflow found under .github/workflows',
  );
  process.exit(1);
}

const passed = new Set();
for (const file of workflows) {
  // Commented-out keys are not passed: a `# VITE_X: removed` would hide a real miss.
  const body = readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line))
    .join('\n');
  for (const match of body.matchAll(/(VITE_[A-Z0-9_]+)\s*:/g)) {
    passed.add(match[1]);
  }
}

const missing = [...used].filter(([name]) => !passed.has(name));
const unused = [...passed].filter((name) => !used.has(name));

for (const name of unused) {
  console.log(
    `check-deploy-env: note: ${name} is passed by ${workflows.join(', ')} but never read in src/`,
  );
}
if (missing.length > 0) {
  for (const [name, where] of missing) {
    console.error(
      `check-deploy-env: ${name} is read at ${where} but not passed by ${workflows.join(', ')}`,
    );
  }
  console.error('check-deploy-env: the deployed app would get undefined for those values');
  process.exit(1);
}
console.log(
  `check-deploy-env: ok (${used.size} VITE_* read, all passed by ${workflows.length} workflow(s))`,
);
