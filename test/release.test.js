'use strict';
// Versioning and releases are done by release-please only (see README, "Releases").
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const workflows = fs.readdirSync(path.join(root, '.github', 'workflows')).map(f => [f, read(`.github/workflows/${f}`)]);

test('release-please: one package at the root, node release type, tags vX.Y.Z, CHANGELOG.md', () => {
  const config = JSON.parse(read('release-please-config.json'));
  assert.match(config['bootstrap-sha'], /^[0-9a-f]{40}$/);
  assert.deepEqual(Object.keys(config.packages), ['.']);
  const pkg = config.packages['.'];
  assert.equal(pkg['release-type'], 'node', 'updates package.json (and its lock file), no extra version file');
  assert.equal(pkg['changelog-path'], 'CHANGELOG.md');
  assert.equal(config['include-component-in-tag'], false);
  assert.equal(pkg['include-component-in-tag'], false);
  assert.notEqual(config['include-v-in-tag'], false);
  assert.equal(pkg['extra-files'], undefined, 'no second version file');
  assert.equal(fs.existsSync(path.join(root, 'version.txt')), false);
});

test('the manifest, package.json and package-lock.json agree on the version', () => {
  const manifest = JSON.parse(read('.release-please-manifest.json'));
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(manifest, { '.': pkg.version });
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
});

test('release workflow: release-please on push to main (ci.yml tests the same push), nothing else releases', () => {
  const wf = read('.github/workflows/release.yml');
  assert.match(wf, /on:\n  push:\n    branches: \[main\]\n  workflow_dispatch:/);
  assert.match(wf, /permissions:\n  contents: write\n  pull-requests: write/);
  assert.match(wf, /uses: googleapis\/release-please-action@[0-9a-f]{40} # v\d+\./);
  assert.match(wf, /config-file: release-please-config\.json/);
  assert.match(wf, /manifest-file: \.release-please-manifest\.json/);
  assert.doesNotMatch(wf, /needs: test/, 'tests run once, in ci.yml');
  for (const [file, text] of workflows) {
    assert.doesNotMatch(text, /gh release create|git tag |git push/, `${file} must not tag, push or release by hand`);
  }
});

test('PR checks: conventional PR titles and commits; tests on pull requests', () => {
  const pr = read('.github/workflows/pr-title.yml');
  assert.match(pr, /amannn\/action-semantic-pull-request@[0-9a-f]{40} # v\d+\./);
  for (const t of ['feat', 'fix', 'docs', 'chore', 'refactor', 'test', 'ci', 'perf', 'build']) assert.match(pr, new RegExp(`\\n            ${t}\\n`), t);
  assert.match(pr, /wagoid\/commitlint-github-action@[0-9a-f]{40} # v6\./);
  assert.match(read('commitlint.config.mjs'), /@commitlint\/config-conventional/);
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /on:\n  pull_request:\n(    .*\n)*  push:\n    branches: \[main\]/);
  assert.match(ci, /paths-ignore: \["\.release-please-manifest\.json", "CHANGELOG\.md", "package\.json", "package-lock\.json"\]/);
  assert.match(ci, /run: npm test/);
});
