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
