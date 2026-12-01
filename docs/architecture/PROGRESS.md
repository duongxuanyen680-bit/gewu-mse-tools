# 架构治理进度

全貌见 `MAP.md`，决策见 `ADR.md`，待办见 `BACKLOG.md`。

分支 `claude/stoic-johnson-4gh2qa`。每批一个提交，提交前跑 `npm test` 和 `npm run verify`。

## 验证方式

- `npm test`：起点 35 个文件、371 项全过。
- `npm run verify`：仓库里的基准图是另一台机器拍的，本机字体不同，文字处全部不符。治理期间在本机用未改动的 `src` 重拍一份基准，只作本地对照，不提交。

## 批次

| 批 | 内容 | 状态 |
| --- | --- | --- |
| 1 | Chrome 出处归一，修复 `npm run verify` | 完成 |
| 2 | 三维运行时归一：`createView` 吸收三份手写实现，`disposeTree` 吸收六份释放代码，加架构约束测试 | 完成 |
| 3 | 模块注册表 `src/registry.js`，删去 IDENTITY、BLURBS 和截图脚本里的清单 | 完成 |
| 4 | SVG 工厂 `src/svg.js` 和铁碳坐标换算 `plotFrame` 归一 | 完成 |
| 5 | 颜色解析与混色归一 `core/color.js`；铁碳调色板归 `core/palette.js`；删去无读者的调色数据 | 完成 |
| 6 | ESLint 分层约束进 `npm run check` 和 CI；清掉 lint 查出的死代码 | 完成 |
| 7 | 去掉 JS 里 33 处设计变量回退色 | 完成 |
| 8 | `ui.js` 拆出 `notation.js`，删去无调用的 `exportPng` | 完成 |
| 9 | 模块生命周期契约写明；运行时样式表并入 `styles.css` | 完成 |
| 10 | 明暗存储键导出为 `THEME_KEY` 并与首帧脚本对齐检查；README 站名改正 | 完成 |
| 11 | 长审计改为 `--mode audit` 显式开启，`npm run audit` 补上有限互溶全量审计 | 完成 |
| 12 | 架构地图 `MAP.md`（分层、模块、契约、状态归属、单一出处、技术方案、有意保留的重复）；架构测试加引用无环检查 | 完成 |
| 13 | 删去 8 个无调用的 core 函数，28 个只在本文件用的导出改为私有，加「导出须有读者」约束 | 完成 |
| 14 | 删去 3 个无读者的 CSS 类和 1 个变量，加样式表读者约束 | 完成 |
| 15 | 浏览器测试夹具归一 `startApp`；奥氏体转变补交互测试；其 530 行 `draw()` 按图层拆开（逐元素对照一致） | 完成 |

## 暂停点（2026-11-30，按用户要求暂停）

工作树干净，全部提交已推到 `claude/stoic-johnson-4gh2qa`。最后一次全量检查（第 14 批后）：lint 通过，`npm test` 382 项通过，构建通过，`npm run verify` 41/41（本机基准），`npm run audit` 22 项通过。第 15 批另跑过 lint、架构测试、`ttt.interact.test.js`、铁碳接缝测试和 20 步逐元素对照，全部通过。

下一步（未开始改代码）：按 ADR-014 的做法拆大绘制函数。
1. 铁碳 `modules/fec.js` 的 `draw()`（约 250 行）。逐元素对照脚本已写好但还没跑完，脚本在会话临时目录，恢复时需要重写：基准 worktree 对当前仓库，按步比较 `#stage`、`#side` 的 HTML（去掉临时的 `tick` 类）；步骤覆盖各成分与温度、按组织、非法输入、点选、悬停、复位、暗场、窄屏。
2. 三元 `modules/ternary.js` 的 `drawFlat`（约 393 行）和 `drawSpace`（约 220 行）。先补交互测试，并确认不触及 HOSTING.md 说的三元几何部分。
3. 极射投影、位错的函数已在 80 行以内，暂不拆。

本机截图对照的做法：改 `src` 前用干净的 `src` 跑 `node qa/verify/verify.mjs --update`，对 `qa/verify-baseline/*` 设 `git update-index --skip-worktree`，结束时取消并 `git checkout -- qa/verify-baseline`。不要提交本机基准图。

待确认事项见 `BACKLOG.md` 的 P1–P8。
| 16 | 铁碳 `draw()`（约 250 行）拆成 `readAlloy`、`drawPhaseMap`、`drawAxes`、`drawLabels`、`paintSide`；71 步逐元素对照一致，截图 41/41 | 完成 |
