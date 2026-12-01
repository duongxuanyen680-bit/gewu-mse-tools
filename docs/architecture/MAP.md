# 架构地图

格物是纯前端的静态站：Vite 构建，没有后端、账号和网络请求。每个教学模块是一张「试样」：左边侧栏是设定和读数，右边画面是三维（three.js）或 SVG 图。数值都在浏览器里算。

## 分层

```
index.html ──► src/main.js（壳层）
                 │
                 ├─ src/registry.js      模块清单（唯一出处）
                 ├─ src/launch.js ─► src/launch-cloud.js   启动页与粒子云
                 ├─ src/export.js        导出 PNG（合成画面叠层、加水印）
                 └─ 按需载入 src/modules/<模块>.js
                                  │
       公共基础 ◄─────────────────┤
       src/scene.js     三维运行时 createView、disposeTree、箭头、线、文字精灵
       src/svg.js       SVG 元素工厂
       src/theme.js     明暗、cssVar、THEME_KEY
       src/ui.js        画面右上角工具按钮
       src/notation.js  指数输入归一、报错、上横线
       src/marks.js     标本铭牌标志
                                  │
       src/core/ ◄────────────────┘   纯计算：几何、晶体学、相图、动力学、颜色
```

依赖只朝下走。ESLint（`eslint.config.js`）执行三条边界：core 不碰 DOM、不引 core 以外的文件；模块不引壳层、不互相引用；公共基础不认识具体模块。架构测试另查静态引用无环。

## 模块

| hash | 模块 | 画面 | 模块文件 | core |
| --- | --- | --- | --- | --- |
| crystal | 晶面与晶向 | 三维 | `modules/crystal.js` | `core/crystal.js`、`core/geom.js` |
| stereo | 极射投影 | 三维 | `modules/stereo.js` | `core/stereo.js`、`core/crystal.js` |
| fe-c | 铁碳相图 | SVG | `modules/fec.js`、`modules/fec-micro.js` | `core/fec.js`、`core/palette.js` |
| structures | 典型结构 | 三维 | `modules/structures.js` | `core/structures.js` |
| lattice | 点阵与间隙 | 三维 | `modules/lattice.js` | `core/lattice.js` |
| dislocation | 位错交割 | 三维 | `modules/dislocation.js` | `core/dislocation.js` |
| ternary | 三元相图 | 三维 + SVG | `modules/ternary.js`（侧栏与接线）、`ternary-common.js`、`ternary-flat.js`、`ternary-space.js` | `core/ternary.js`（公开接口），实现分层在 `core/ternary-{geometry,models,regions,volumes,vertical,amounts,labels,style}.js`；`core/ternary-iso.js` |
| ttt | 奥氏体转变 | SVG | `modules/ttt.js` | `core/ttt.js` |
| changelog | 更新日志 | HTML | `modules/changelog.js` | — |

加一个模块：在 `registry.js` 加一条；写 `modules/<hash>.js` 导出 `mount`；在 `marks.js` 画标志、`launch-cloud.js` 加粒子形态、`styles.css` 加 `--mod` 和 `--heat`。架构测试会提示漏了哪一样。

## 模块契约

`mount(stage, side)` 往两个容器里建内容，返回 `{ destroy?, capture? }`。侧栏骨架是模块顶层的 `SIDEBAR_HTML`（或 `sidebarHtml(初值)`），`mount` 只做接线。`stage`、`side` 归壳层，换模块时由壳层清空。`destroy()` 只释放监听、计时器、观察器和 GPU 资源。`capture()` 返回画布或 SVG，壳层负责叠图名牌、图例和水印后导出。

## 状态归属

| 状态 | 归属 | 持久化 |
| --- | --- | --- |
| 当前模块 | 地址栏 hash，`main.js` 读 | 地址 |
| 明暗 | `theme.js`；`index.html` 首帧前先定 | `localStorage['lattice-bench-theme']`（对外契约，不改名） |
| 各模块设定 | 各模块 `mount` 闭包里的 `state` | 无，换模块即丢 |
| 三元模型温度参数 | `core/ternary-models.js`、`core/ternary-iso.js` 模块级变量 | 无（见任务池 P5） |
| core 计算缓存 | `core/memo.js` 统一登记，改温度时 `clearMemos()` 全部清空 | 无 |
| 三维相机与渲染 | `scene.createView` 返回的视图 | 无 |

## 单一出处

| 概念 | 出处 |
| --- | --- |
| 模块清单与身份 | `src/registry.js` |
| 颜色、字体、间距等设计令牌 | `src/styles.css`（`DESIGN.md` 说明用法） |
| 颜色字符串解析与混色 | `src/core/color.js` |
| 铁碳相区填色（亮暗） | `src/core/palette.js` |
| 三维运行时 | `src/scene.js` 的 `createView` |
| 物体树释放 | `src/scene.js` 的 `disposeTree` |
| SVG 元素 | `src/svg.js` |
| 指数记号 | `src/notation.js`（解析在各 core） |
| 本机 Chrome | `qa/shell-lib.mjs` |

## 技术方案

| 方面 | 方案 |
| --- | --- |
| 构建 | Vite 6，静态产物，Cloudflare Pages |
| 三维 | three.js 0.170，正交或透视相机，按需渲染（拖动时才逐帧画） |
| 二维图 | 手写 SVG |
| 样式 | 一个 `styles.css`，CSS 变量做明暗两套；不在运行时注入样式 |
| 测试 | Vitest；core 纯函数单测；happy-dom 测壳层；`src/architecture.test.js` 守架构 |
| 截图回归 | Playwright + pixelmatch（`npm run verify`），基准随机器字体 |
| 静态检查 | ESLint 9 平面配置 |
| CI | GitHub Actions：lint、`npm test`、构建 |

## 有意保留的重复

- `core/ternary-audit.js` 自带一套几何（叉积、点在多边形内、裁剪）。它是独立审计器，不与被审的 `core/ternary.js` 共用实现。
- 各模块的三维文字精灵各画各的：上横线排法、描边、底框、字号都不同，共同部分只有几行贴图代码。
- 各模块表单的报错与 `aria-invalid` 处理形状不同，抽成公共函数只会是一层 `setAttribute` 的转发。
