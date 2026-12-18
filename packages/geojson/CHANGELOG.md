# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.12.1](https://github.com/constructive-io/constructive-3d/compare/@constructive-3d/geojson@0.12.0...@constructive-3d/geojson@0.12.1) (2026-12-18)

**Note:** Version bump only for package @constructive-3d/geojson





# 0.12.0 (2026-12-17)

**Note:** Version bump only for package @constructive-3d/geojson





## [0.11.6](https://github.com/constructive-io/constructive-3d/compare/fb38f9dd1d429693c92c13bc45d257a223296db3...5035c73e65667d3c9851849227b9896114f2dc60) (2026-12-17)

**Note:** Version bump only for package @constructive-3d/geojson





## [0.11.5](https://github.com/constructive-io/constructive-3d/compare/fb38f9dd1d429693c92c13bc45d257a223296db3...cea6479f4e995427078046f172334fbfbc623065) (2026-12-17)

**Note:** Version bump only for package @constructive-3d/geojson





## [0.11.4](https://github.com/constructive-io/constructive-3d/compare/eb58afab12aeaadd26f0a78840216b6f5d20c2bc...fb38f9dd1d429693c92c13bc45d257a223296db3) (2026-12-17)

**Note:** Version bump only for package @constructive-3d/geojson





## [0.11.3](https://github.com/constructive-io/constructive-3d/compare/5dfcef742d82dcd8204f501981a9941a3d83174f...eb58afab12aeaadd26f0a78840216b6f5d20c2bc) (2026-12-16)

**Note:** Version bump only for package @constructive-3d/geojson





## [0.11.2] (2026-12-16)

* Follow `@constructive-3d/core` 0.22.0.

## [0.11.1] (2026-12-12)

* Update the core dependency to `^0.21.0` ([#178](https://github.com/constructive-io/constructive-3d/pull/178), [#179](https://github.com/constructive-io/constructive-3d/pull/179)).

# [0.11.0] (2026-12-07)

* Update the core dependency to `^0.20.0` ([#172](https://github.com/constructive-io/constructive-3d/pull/172)).

## [0.10.1] (2026-12-07)

* Update the core dependency to `^0.19.0` ([#167](https://github.com/constructive-io/constructive-3d/pull/167)).

# [0.10.0] (2026-12-06)

**Note:** Version bump only for package @constructive-3d/geojson




# [0.9.0] (2026-12-06)

**Note:** Minor bump for package @constructive-3d/geojson: it now depends on @constructive-3d/core 0.15, whose `geo:copy` drops the `graph` and `seed` props.





# [0.8.0](https://github.com/constructive-io/constructive-3d/compare/b641c4ae556dd92d80d858cfe02d7e47f5af89bb...5dfcef742d82dcd8204f501981a9941a3d83174f) (2026-12-06)


### Features

* **core:** terrain heightfields and draping (#93) ([8140ea9](https://github.com/constructive-io/constructive-3d/commit/8140ea9aa684a348fcdd65b9c78e4158915a99a1))
* **geojson:** fetch GeoJSON at load time, resample it, map it to scene curves (#80) ([fecd431](https://github.com/constructive-io/constructive-3d/commit/fecd4318ac8534648472f2c6370c6cc0d8e894e6))
* **geojson:** scene points, polygon fills and street ribbons, release 0.5.0 (#84) ([8834948](https://github.com/constructive-io/constructive-3d/commit/8834948ce55c6ec2700aa46668463ae0b5ae6b2c))
* **geojson:** topology-aware resampling and borders(), release 0.4.0 (#82) ([192a813](https://github.com/constructive-io/constructive-3d/commit/192a813e416e03375c765f822d00b0aa40ea8df2))





# [0.7.0] (2026-12-06)

### Features

* Use `@constructive-3d/core@^0.11.0` for procedural geometry evaluation.





# [0.6.0] (2026-12-06)


### Features

* **geojson:** optionally drape GeoJSON points, curves, and ribbons over terrain (#93) ([8140ea9](https://github.com/constructive-io/constructive-3d/commit/8140ea9aa684a348fcdd65b9c78e4158915a99a1))





# 0.5.0 (2026-12-06)


### Features

* **geojson:** `toScenePoints`, `toSceneFills` and `toSceneRibbons` for labels, trees, filled polygons and street ribbons (#84)

# 0.4.0 (2026-12-06)


### Features

* **geojson:** topology-aware resampling (`topology: true`) and `borders()`, so shared borders are simplified and drawn once (#82)

# 0.3.0 (2026-12-06)


### Features

* **geojson:** fetch GeoJSON at load time, resample it, map it to scene curves (#80) ([fecd431](https://github.com/constructive-io/constructive-3d/commit/fecd431))



# 0.2.0 (2026-12-06)


### Features

* **geojson:** scaffold @constructive-3d/geojson with Douglas-Peucker simplifyLine ([d572b73](https://github.com/constructive-io/constructive-3d/commit/d572b73a77946d7543bf83b63daca5c26c75f94a))
