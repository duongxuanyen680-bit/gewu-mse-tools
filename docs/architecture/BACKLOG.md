# 治理任务池

状态：待做 / 进行中 / 完成 / 待确认（需要产品或维护者决定）。

| 编号 | 领域 | 问题 | 状态 |
| --- | --- | --- | --- |
| T1 | 工具链 | `qa/shell-lib.mjs` 缺失，Chrome 路径与参数四处各写一份 | 完成 |
| T2 | 三维视图 | `scene.createView` 之外，lattice、structures、ternary 各自手写一套渲染器、相机、控制器、按需渲染循环、截图和销毁 | 完成 |
| T3 | 三维视图 | `scene.js` 按 `data-module` 猜背景色，渲染层反向依赖模块身份 | 完成 |
| T4 | 模块注册 | 模块名、简介、人名代号分散在 `main.js`、`launch.js`、`marks.js`；`qa/shoot.mjs` 漏了 ttt | 完成 |
| T5 | 文档 | README 提到不存在的 `qa/shoot-ternary.mjs` | 完成 |
| P1 | 设计规范 | DESIGN.md 写「八段回火色，八个页签各占一段」。现在有九个页签，奥氏体转变和更新日志共用 `--h8`。要加第九段还是让更新日志不占色段，需要设计决定 | 待确认 |
| T6 | 公共基础 | SVG 元素工厂三份、铁碳坐标换算两份 | 完成 |
| T7 | 公共基础 | 颜色解析七份、混色三份；调色板里有无读者的数据和别名 | 完成 |
| T8 | 工具链 | 没有 lint：未定义标识符、未用的导入只能靠运行时发现（本轮改动里就出过一次漏导入） | 完成 |
| P2 | 调色板 | `core/palette.js` 的 `PHASE` 与 `PHASE_ADJACENT` 只被 `arrow.test.js` 读；三元模块用 `core/ternary.js` 自己的相色。删掉需要删一条旧断言，按维护规矩不能自行删 | 待确认 |
| T9 | 设计系统 | JS 在 `cssVar` 后抄写回退色，部分抄错 | 完成 |
| T10 | 模块契约 | 模块 destroy 与壳层重复清理 DOM；两个模块运行时注入样式表 | 完成 |
| T11 | 测试 | 长审计按 npm 脚本名跳过；有限互溶全量审计没有任何脚本会跑 | 完成 |
| P3 | 测试 | `npm run verify` 没有奥氏体转变的截图。加截图要在维护者本机重拍基准，按维护规矩在确认合并后统一做 | 待确认 |
| P4 | 调试钩子 | `stage.__crystal`（暴露识图答案）、`window.__labelStrategy`、`window.__dislocationLabels` 在仓库里没有读者，可能是外部审计工具在用。确认没有外部调用方后删除 | 待确认 |
| P5 | 三元 core | 模型温度参数与缓存是 `core/ternary.js`、`core/ternary-iso.js` 的模块级可变状态（`setModelTemps`、`setIsoMelt`）。改成显式传参是三元几何的大改，维护规矩要求先确认 | 待确认 |
| P6 | 三元 core | `core/ternary.js` 4300 行、`modules/ternary.js` 3100 行。按标注布局、冷却、截面拆文件可以提高可读性，但属于三元几何改动，需确认 | 待确认 |
| P7 | 设计系统 | `--ray`（ray-rose）、`--motion`（motion-blue）在 DESIGN.md 登记，图上没有元素用。删掉要改设计文档和调色快照，需设计决定 | 待确认 |
