// Commit messages follow conventional commits (checked on every PR by .github/workflows/pr-title.yml).
// The same types as PR titles; release-please reads fix:, feat: and feat!: / BREAKING CHANGE.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [2, 'always', ['feat', 'fix', 'docs', 'chore', 'refactor', 'test', 'ci', 'perf', 'build']],
  },
};
