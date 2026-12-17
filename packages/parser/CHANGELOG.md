# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# 0.10.0 (2026-12-17)

**Note:** Version bump only for package @constructive-3d/parser





## [0.9.3](https://github.com/constructive-io/constructive-3d/compare/fb38f9dd1d429693c92c13bc45d257a223296db3...5035c73e65667d3c9851849227b9896114f2dc60) (2026-12-17)

**Note:** Version bump only for package @constructive-3d/parser





## [0.9.2](https://github.com/constructive-io/constructive-3d/compare/fb38f9dd1d429693c92c13bc45d257a223296db3...cea6479f4e995427078046f172334fbfbc623065) (2026-12-17)

**Note:** Version bump only for package @constructive-3d/parser





## [0.9.1](https://github.com/constructive-io/constructive-3d/compare/eb58afab12aeaadd26f0a78840216b6f5d20c2bc...fb38f9dd1d429693c92c13bc45d257a223296db3) (2026-12-17)

**Note:** Version bump only for package @constructive-3d/parser





# [0.9.0](https://github.com/constructive-io/constructive-3d/compare/5dfcef742d82dcd8204f501981a9941a3d83174f...eb58afab12aeaadd26f0a78840216b6f5d20c2bc) (2026-12-16)


### Features

* add namespaced import PATH as NAME command to Spec 2 (#167) ([1bd3ad9](https://github.com/constructive-io/constructive-3d/commit/1bd3ad97570a770018eca26bbdbf0f2831f659f5))





# [0.8.0] (2026-12-07)

### Features

* Recognize `import PATH as NAME` as a Spec 2 command without expanding it as a textual include ([#167](https://github.com/constructive-io/constructive-3d/pull/167)).

# [0.7.0](https://github.com/constructive-io/constructive-3d/compare/b641c4ae556dd92d80d858cfe02d7e47f5af89bb...5dfcef742d82dcd8204f501981a9941a3d83174f) (2026-12-06)


### Features

* path-following camera (`camera follow`) and `constructive-3d render` snapshots (#88) ([445b5ac](https://github.com/constructive-io/constructive-3d/commit/445b5ac85777629bc6d76c64260d907677641b54))
* **spec2:** gable, hip and baywindow architectural primitives (#86) ([f8711b3](https://github.com/constructive-io/constructive-3d/commit/f8711b3f61dcd7d4dc56163a619ae596b14f35ab))





# [0.6.0] (2026-12-06)


### Features

* recognize `camera follow` as a Spec 2 command when reading Spec 1 (#88) ([445b5ac](https://github.com/constructive-io/constructive-3d/commit/445b5ac85777629bc6d76c64260d907677641b54))





# [0.5.0] (2026-12-06)


### Features

* **parser:** report gable, hip and baywindow as Spec 2 commands when reading Spec 1 (#86) ([f8711b3](https://github.com/constructive-io/constructive-3d/commit/f8711b3f61dcd7d4dc56163a619ae596b14f35ab))





# [0.4.0](https://github.com/constructive-io/constructive-3d/compare/7a744deef53b5dea5f169d5f65fcdc8dd21db554...b641c4ae556dd92d80d858cfe02d7e47f5af89bb) (2026-12-06)


### Bug Fixes

* explain why timed edits do not take hold (#56) ([403e378](https://github.com/constructive-io/constructive-3d/commit/403e3787d496db67ee016cefafbe9d3af096abe5))
* keep bare scene names literal in Spec 1 (#61) ([6e452d3](https://github.com/constructive-io/constructive-3d/commit/6e452d3156f505db1c031a00f5337aaf8fa02b84))
* **parser:** keep quoted strings literal during Spec 2 scanning (#55) ([aa0fe50](https://github.com/constructive-io/constructive-3d/commit/aa0fe507c51f42a659da6ed499066fcec661588f))
* preserve slash-prefixed selection names in Spec 1 (#64) ([11edbc2](https://github.com/constructive-io/constructive-3d/commit/11edbc23b504818910ce78a6a1121b2a7897ecfc))


### Features

* **core:** implement @constructive-3d/core Spec 2 evaluator and conformance/v2 fixtures (#40) ([ff2ab00](https://github.com/constructive-io/constructive-3d/commit/ff2ab00d08349fe9158385ca9f472d7bd51a5f59))
* **core:** specify and implement unified context registry, /audio, /geo, and plugin extension contexts (#48) ([1abc97d](https://github.com/constructive-io/constructive-3d/commit/1abc97d6c2bb45d7ae1b01c9270e189e79047e2b))
* Spec 1 readers stop on Spec 2 lines and name Spec 2 (#44) ([344fea7](https://github.com/constructive-io/constructive-3d/commit/344fea72952a8e81c4562c061c976545625b5cfc))





# [0.3.0] (2026-12-05)


### Bug Fixes

* explain why timed edits do not take hold (#56) ([403e378](https://github.com/constructive-io/constructive-3d/commit/403e3787d496db67ee016cefafbe9d3af096abe5))
* keep bare scene names literal in Spec 1 (#61) ([6e452d3](https://github.com/constructive-io/constructive-3d/commit/6e452d3156f505db1c031a00f5337aaf8fa02b84))
* **parser:** keep quoted strings literal during Spec 2 scanning (#55) ([aa0fe50](https://github.com/constructive-io/constructive-3d/commit/aa0fe507c51f42a659da6ed499066fcec661588f))
* preserve slash-prefixed selection names in Spec 1 (#64) ([11edbc2](https://github.com/constructive-io/constructive-3d/commit/11edbc23b504818910ce78a6a1121b2a7897ecfc))


### Features

* **core:** implement @constructive-3d/core Spec 2 evaluator and conformance/v2 fixtures (#40) ([ff2ab00](https://github.com/constructive-io/constructive-3d/commit/ff2ab00d08349fe9158385ca9f472d7bd51a5f59))
* **core:** specify and implement unified context registry, /audio, /geo, and plugin extension contexts (#48) ([1abc97d](https://github.com/constructive-io/constructive-3d/commit/1abc97d6c2bb45d7ae1b01c9270e189e79047e2b))
* Spec 1 readers stop on Spec 2 lines and name Spec 2 (#44) ([344fea7](https://github.com/constructive-io/constructive-3d/commit/344fea72952a8e81c4562c061c976545625b5cfc))





## [0.2.5] (2026-12-05)


### Bug Fixes

* Keep slash-prefixed names literal in Spec 1 `s`, `select`, and timed selection ([#64](https://github.com/constructive-io/constructive-3d/pull/64)).





## [0.2.4] (2026-12-05)


### Bug Fixes

* Report Spec 2 path position operands in Spec 1 scenes ([#57](https://github.com/constructive-io/constructive-3d/pull/57)).
* Keep unquoted `name` and `s` operands such as `ch(1)` literal during Spec 2 scanning ([#61](https://github.com/constructive-io/constructive-3d/pull/61)).





## [0.2.3] (2026-12-05)


### Bug Fixes

* **parser:** keep quoted strings literal during Spec 2 scanning (#55) ([aa0fe50](https://github.com/constructive-io/constructive-3d/commit/aa0fe507c51f42a659da6ed499066fcec661588f))





## [0.2.2] (2026-12-05)

**Note:** Version bump only for package `@constructive-3d/parser`





## [0.2.1] (2026-12-05)


### Features

* Support Spec 2 expansion options, string inputs, headerless includes, and Spec 1 stop-on-Spec-2 diagnostics (#40, #44, #48)





# [0.2.0] (2026-12-04)

**Note:** Version bump only for package @constructive-3d/parser





## 0.1.1 (2026-12-04)

**Note:** Version bump only for package @constructive-3d/parser
