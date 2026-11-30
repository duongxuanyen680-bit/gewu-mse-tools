# 三元审计基线

基线对着本仓库 `master` `7ece4a4` 的 `src/core/ternary.js` 实测冻结。审计器来自 audit20 `c6502e3` 的 `ternary-audit.js`。阈值、`severity` 和判定函数没有改。`spot-checks.json` 没有读者，没有拷进本仓库。

计数是 `auditAll()` 对五个模型各扫一遍的问题条数。冷却网格步长 `0.01`，每个模型 `pointCount` 为 `5151`。`COOLING_PHASES` 只在非豁免跳相且六个邻点不能全部合法时出现。这次五个模型都是 0。

## 命令

`npm test` 通过。16 个测试文件，241 个测试（含二元边补窄区回归 2 个）。`ternary-audit.unit.test.js` 18 个，`ternary-audit.test.js` 在 `npm test` 下 4 个。`npm_lifecycle_event === 'test'` 时不跑 5151 点的长审计，那一组在 `npm run audit`。

`npm run audit` 通过。1 个测试文件，16 个测试。耗时 157.99 秒。没有打印「更新基线提示」。

`npm run build` 通过。Vite 1.58 秒完成。产物里没有 `COOLING_PROBE`、`checkCooling` 或 `ternary-audit`。

`node run-audit.mjs` 退出码 0。末行是 `总数: 124`。

## 按 code

`COOLING_PHASES` 五个模型都是 0，合计 0。

`COOLING_DEGENERATE` 合计 42。insoluble 2，limited 19，mixed 6，quasi 12，peri 3。这些条目的 severity 是 info，不进 `failureCount`。

| 模型 | code | 条数 |
| --- | --- | ---: |
| insoluble | COOLING_DEGENERATE | 2 |
| insoluble | COOLING_PHASES | 0 |
| limited | COOLING_DEGENERATE | 19 |
| limited | COOLING_PHASES | 0 |
| limited | NEAR_HORIZONTAL | 5 |
| mixed | AREA_SUM | 1 |
| mixed | COOLING_DEGENERATE | 6 |
| mixed | COOLING_PHASES | 0 |
| mixed | COOLING_START | 1 |
| mixed | HORIZONTAL_ENDCAP | 4 |
| mixed | HORIZONTAL_NONINVARIANT | 6 |
| mixed | INVALID_POLYGON | 2 |
| mixed | NEAR_HORIZONTAL | 4 |
| quasi | COOLING_DEGENERATE | 12 |
| quasi | COOLING_PHASES | 0 |
| quasi | HORIZONTAL_ENDCAP | 8 |
| quasi | HORIZONTAL_NONINVARIANT | 11 |
| quasi | INVALID_POLYGON | 1 |
| quasi | NEAR_HORIZONTAL | 8 |
| peri | AREA_SUM | 1 |
| peri | COOLING_DEGENERATE | 3 |
| peri | COOLING_PHASES | 0 |
| peri | COOLING_REPEAT | 1 |
| peri | HORIZONTAL_ENDCAP | 13 |
| peri | HORIZONTAL_NONINVARIANT | 9 |
| peri | INVALID_POLYGON | 1 |
| peri | NEAR_HORIZONTAL | 6 |

`COOLING_REPEAT` 成分快照只剩 peri 的 `16/77/7`。insoluble、limited、mixed、quasi 的快照是空数组。

测试对象里不写条数为 0 的 code。缺省预算是 0，所以之后若出现 `COOLING_PHASES`，`npm run audit` 会失败。

相对 audit20 `c6502e3` 的旧基线，变了的正数 code 只有这些。limited 的 `COOLING_DEGENERATE` 从 16 到 19，`COOLING_REPEAT` 从 24 到 0。quasi 的 `COOLING_DEGENERATE` 从 11 到 12，`COOLING_REPEAT` 从 20 到 0，`NEAR_HORIZONTAL` 从 11 到 8。其余正数 code 与那份旧基线相同。

## 按检查项

`node run-audit.mjs` 按检查项打印的条数，含 info。

| 模型 | ties | amounts | section | areas | adjacency | cooling | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| insoluble | 0 | 0 | 0 | 0 | 0 | 2 | 2 |
| limited | 0 | 0 | 5 | 0 | 0 | 19 | 24 |
| mixed | 0 | 0 | 14 | 3 | 0 | 7 | 24 |
| quasi | 0 | 0 | 27 | 1 | 0 | 12 | 40 |
| peri | 0 | 0 | 28 | 2 | 0 | 4 | 34 |

五模型合计 124。其中失败 34，诊断 90。合计比上一版少 441，少的全是 insoluble。

| 模型 | failureCount 合计 | diagnosticCount 合计 |
| --- | ---: | ---: |
| insoluble | 0 | 2 |
| limited | 0 | 24 |
| mixed | 10 | 14 |
| quasi | 12 | 28 |
| peri | 12 | 22 |

冷却失败只有两条，都不是 `COOLING_PHASES`。mixed 的 `COOLING_START` 是 1。peri 的 `COOLING_REPEAT` 是 1。
