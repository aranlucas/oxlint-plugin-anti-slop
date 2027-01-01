# Changelog

## [0.1.5](https://github.com/aranlucas/oxlint-plugin-anti-slop/compare/v0.1.4...v0.1.5) (2027-01-01)


### Bug Fixes

* recognize wrapped and template literal typeof availability checks ([#60](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/60)) ([cb06ea1](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/cb06ea1baad1778d9ef69725c331b6aa96f57511))
* scope safety comments to the assertions they justify ([#58](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/58)) ([d0b2085](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/d0b2085226f12a7c7c10e660af1340ba90387673))
* stop false positives on parenthesized, destructured and qualified syntax ([#63](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/63)) ([5c6b092](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/5c6b092411ad0db66f05a177a69b9a85a06144a4))

## [0.1.4](https://github.com/aranlucas/oxlint-plugin-anti-slop/compare/v0.1.3...v0.1.4) (2026-12-25)


### Bug Fixes

* report correct findings in ESLint for rules that compare positions ([#54](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/54)) ([c13d5b5](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/c13d5b522170c25f77616a396f49ce4c054b238e))


### Performance Improvements

* stop spacing rule scanning the whole file per statement ([#51](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/51)) ([d2e3e01](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/d2e3e01e54ac62e7545bb5e46649c9e2ec0392af))

## [0.1.3](https://github.com/aranlucas/oxlint-plugin-anti-slop/compare/v0.1.2...v0.1.3) (2026-12-23)


### Bug Fixes

* detect module mocks through Vitest’s vitest API ([#44](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/44)) ([795c44d](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/795c44d16b91b6e57db1f809dff7113e7d77f6c8))
* ignore external keys and specifiers in symbol naming checks ([#40](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/40)) ([ab89794](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/ab89794051c8777a6601461a9fc4da308515a12e))
* respect TypeScript import-equals aliases in dictionary diagnostics ([#39](https://github.com/aranlucas/oxlint-plugin-anti-slop/issues/39)) ([16f54fe](https://github.com/aranlucas/oxlint-plugin-anti-slop/commit/16f54feaadc5fca86ab0160633307593affbb12a))
