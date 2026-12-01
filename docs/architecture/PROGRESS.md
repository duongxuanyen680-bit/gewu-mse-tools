# 架构治理进度

全貌见 `MAP.md`，决策见 `ADR.md`，待办见 `BACKLOG.md`。

分支 `claude/stoic-johnson-4gh2qa`。每批一个提交，提交前跑 `npm test` 和 `npm run verify`。

## 验证方式

- `npm test`：起点 35 个文件、371 项全过。
- `npm run verify`：仓库里的基准图是另一台机器拍的，本机字体不同，文字处全部不符。治理期间在本机用未改动的 `src` 重拍一份基准，只作本地对照，不提交。
- 拆大函数时另用逐步对照：同一串操作在改动前后各跑一遍，逐步比较 `#stage`、`#side` 的完整 HTML（三维画面再比画面像素），必须完全一致。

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
| 16 | 铁碳 `draw()`（约 250 行）拆成 `readAlloy`、`drawPhaseMap`、`drawAxes`、`drawLabels`、`paintSide`；71 步逐元素对照一致，截图 41/41 | 完成 |
| 17 | 三元 `drawFlat`（约 390 行）拆出 `drawIsoSection`、`drawProjection`；63 步逐元素对照一致 | 完成 |
| 18 | 三元 `drawSpace`（约 220 行）拆出 `drawSpaceCut`、`drawSpaceMarks`；55 步逐元素加逐像素对照一致 | 完成 |
| 19 | 三元 `drawProjection` 拆层，四段标注避让归一为 `labelBoard()` | 完成 |
| 20 | 函数自身行数上限进架构测试（185，只降不升）；三元、极射投影的侧栏模板移出 `mount`（DOM 与像素逐步一致） | 完成 |
| 21 | 八个模块的侧栏模板都移出 `mount`；铁碳 `narrowSpec` 按排版阶段拆开（560 组输入输出逐字节一致）；奥氏体转变 `drawCooling` 拆层；导出 `compositeStage` 拆成图名牌、图例、色样三段（16 张导出图逐像素一致）；函数上限降到 181 | 完成 |
| 22 | 铁碳窄屏与桌面的插图、成分线两对平行实现合并（`drawInsetFrame`、`cursorGeometry`，core `insetCursor` 接受插图框，删去模块自己的 `insetDot`）；83 步对照一致 | 完成 |
| 23 | 重构对照工具进仓库：`qa/refactor-ab.mjs`（`npm run ab`），覆盖全部模块 | 完成 |
| 24 | 三元缓存统一登记 `memo()`；`core/ternary.js` 4300 行按依赖分成八层文件，`ternary.js` 只留公开接口 | 完成 |
| 25 | `paintOf` 不再读模块级隐藏全局，改为显式传模型；三元模块拆成 `ternary.js`（侧栏与接线）+ `ternary-common.js` + `ternary-flat.js`（平面画面）+ `ternary-space.js`（立体画面）；模块分文件的 lint 约定推广到同名前缀 | 完成 |
| 26 | 启动页粒子 `render` 拆成四步；`refactor-ab` 加启动页脚本；函数上限降到 170 | 完成 |

## 收尾状态

- 最后一次全量检查：lint 通过；`npm test` 38 个文件 389 项全过；构建通过；`npm run audit` 22 项全过。
- `npm run ab` 全部 11 个脚本从 `1d8df8d`（P1–P7 之前）到当前逐步一致。
- `npm run verify`：用 `1d8df8d` 在本机拍基准、对当前代码比较，原有 41 张全部通过；差异只有读数框闪光的截取时机和零点几像素的抗锯齿，九段色条的变化在阈值以下。新加的 4 张奥氏体转变截图在本机稳定，基准待维护者拍。
- 任务池里待确认的事项都已由维护者决定并完成（P1、P2、P4、P5、P6、P7、P8）。P3 只剩在维护者本机补拍 4 张奥氏体转变基准：合并后跑 `npm run verify -- --update --only ttt`，见 HOSTING.md。

## 收敛结论（2026-12-01，补查清单后更新）

按目标的停止条件判断：不存在可安全实施的进一步改进，高价值治理任务已收敛。依据：

- 重复代码扫描（`src` 非测试文件，7 行窗口）：0 处。
- 治理清单 12 个领域逐项有结论，见 MAP.md「治理清单逐项结论」；补查中修掉了宽 `try` 吞错（ADR-019），对外契约集中进 `src/contracts.test.js`。
- 架构测试 18 项全过：分层、无环、导出有读者、样式有读者、函数自身行数不超过 170、core 无新增模块级可变状态、三元各层只引下层等。
- 任务池没有「待确认」项；考察后不做的候选（X1–X6）都写明了理由。
- 仍在最前面的几个函数（极射投影 `mount` 170 行、三元 `syncSide` 137 行、标注落点 `placeIsoCaption` 135 行）是事件接线或单一职责的排布逻辑，已在上限以内，再拆只是搬代码。
- 唯一剩下的一步是在维护者本机补拍 4 张奥氏体转变截图基准。基准必须用维护者机器的字体拍；在这里拍的基准会让维护者本机每次 verify 都在文字处失败，所以在这里提交是不安全的，不是没做完的改进。
