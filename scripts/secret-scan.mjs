#!/usr/bin/env node
/* global process, console */
// Fail a CI run when a tracked source file contains a credential.
//
// This is deliberately narrow: it scans the code we ship, not tests or docs, and it prints
// only the path/line and the rule name. A public Supabase anon key is not a secret; a service
// role key, a database URL with a password, or a provider token is.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ROOT = process.cwd();
const INCLUDE = /^(?:src|scripts|deploy|public|apps|config)\//;
const INCLUDE_ROOT =
  /^(?:package\.json|vite\.config\.[cm]?[jt]s|next\.config\.[cm]?[jt]s|\.env\.example)$/;
const SKIP = /(?:^|\/)(?:node_modules|dist|build|coverage|\.git)\//;

const rules = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ['anthropic-key', /\bsk-ant-[A-Za-z0-9_-]{20,}\b/],
  ['openai-key', /\bsk-(?:proj|live|test)-[A-Za-z0-9_-]{20,}\b|\bsk-[A-Za-z0-9]{32,}\b/],
  ['aws-key', /\bAKIA[0-9A-Z]{16}\b/],
  ['slack-token', /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ['stripe-key', /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}\b/],
  ['supabase-service-role', /\bSUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["']?[A-Za-z0-9._-]{20,}/],
  ['db-url-with-password', /\bpostgres(?:ql)?:\/\/[^:\s/@]+:[^@\s/]+@/],
  [
    'vite-private-name',
    /\bVITE_[A-Z0-9_]*(?:SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|DB_)[A-Z0-9_]*\b/,
  ],
];

// Lines that are obviously placeholders, environment lookups, or the scanner's own patterns.
const ALLOW = [
  /process\.env\./,
  /import\.meta\.env\./,
  /example/i,
  /placeholder/i,
  /redacted/i,
  /\*\*\*/,
  /<[^>]+>/,
  /your[-_ ]/i,
  /not[-_ ]a[-_ ]secret/i,
  /dummy/i,
  /fixture/i,
  /const SECRET =/,
];

const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)
  .filter((file) => (INCLUDE.test(file) || INCLUDE_ROOT.test(file)) && !SKIP.test(file));

const findings = [];
for (const file of files) {
  let text;
  try {
    text = readFileSync(`${ROOT}/${file}`, 'utf8');
  } catch {
    continue;
  }
  if (text.includes('\0')) continue; // binary
  text.split(/\r?\n/).forEach((line, index) => {
    if (ALLOW.some((allow) => allow.test(line))) return;
    for (const [name, pattern] of rules) {
      if (pattern.test(line)) {
        findings.push(`${file}:${index + 1}  ${name}`);
        break;
      }
    }
  });
}

if (findings.length > 0) {
  console.error('secret-scan: potential credentials in tracked source:');
  for (const finding of findings) console.error(`  ${finding}`);
  console.error('Remove the value, rotate it, and keep it in Bitwarden or the host env file.');
  process.exit(1);
}

console.log(`secret-scan: clean (${files.length} source files)`);
