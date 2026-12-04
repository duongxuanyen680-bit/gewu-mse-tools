# 架构决策记录

每条决策写清背景、选择和被删掉的东西。新代码按这里的约定写；要推翻一条，先在这里改。

## ADR-001 本机 Chrome 只有一个出处

背景：`verify.mjs` 引用的 `qa/shell-lib.mjs` 不在仓库里，`npm run verify` 和 `npm run check` 起不来。Chrome 路径和启动参数另外在 `qa/shoot.mjs`、`src/core/fec.seam.test.js`、`vite.config.js` 各写一份。

决定：`qa/shell-lib.mjs` 导出 `CHROME` 和 `chromeArgs()`。`CHROME_PATH` 优先，否则按平台取默认位置。所有起 Chrome 的脚本和测试都从这里取。

删除：`vite.config.js` 里给 Windows 改写 `CHROME_PATH` 的副作用；`shoot.mjs` 和 `fec.seam.test.js` 里各自的路径和参数。

## ADR-002 三维画面只有一个运行时

背景：`scene.createView` 之外，点阵、典型结构、三元相图各自手写了一整套渲染器、相机、轨道控制、按需渲染循环、尺寸监听、截图和销毁，四份大同小异。晶面、极射投影建完视图后再删灯、改相机、开色调映射。`createView` 自己按 `data-module` 猜画面底色，渲染层反过来认识模块。释放物体树的代码有六份。

决定：`src/scene.js` 的 `createView` 是唯一的三维运行时。模块只用选项描述差异：`projection`、`fov`、`near`、`far`、`position`、`target`、`frame`（自定义取景）、`background`（底色 CSS 变量）、`exposure`（开 ACES 并按明暗取曝光）、`lights`、`controls`、`settle`、`prepend`。取景依赖模块状态时调 `view.refit()`。`disposeTree(node, keep)` 是唯一的物体树释放函数，`keep` 放模块共用的几何体。

行为：七个模块的本地截图对照逐像素一致。三元立体图的「复位视角」现在也把缩放复位，与其他模块一致。

删除：lattice、structures、ternary 里的渲染循环和三份截图实现；`scene.js` 的 `data-module` 分支；`disposeGroup`、`emptyRoot`、`clearGroup`、`disposeObjectTree` 和两份 `clearRoot` 里的遍历；structures 里没用的 `reduced`。

约束：`src/architecture.test.js` 检查只有 `scene.js` 建 `WebGLRenderer` 和引用轨道控制，`scene.js` 不读 `dataset.module`，模块里不出现材质和贴图的 `dispose`。

## ADR-003 模块注册表

背景：一个模块的身份分在三处：`main.js` 写名字和载入函数，`marks.js` 的 `IDENTITY` 写人名代号和术语，`launch.js` 的 `BLURBS` 写简介（页面上没有读者，只有一条测试查它存在）。`qa/shoot.mjs` 另抄一份模块清单，漏了奥氏体转变。

决定：`src/registry.js` 的 `MODULES` 是教学模块的唯一清单，每项含 `hash`、`name`、`persona`、`term`、`blurb`、`load`。`NAV` 在末尾加更新日志。`navEntry(hash)` 按地址查。壳层、启动页、侧栏铭牌、截图脚本都从这里读。

不归进注册表的：标志图形（`marks.js`）、粒子形态（`launch-cloud.js`）、模块色和回火色（`styles.css`）。它们是美术，按 `hash` 对应；架构测试保证每个注册的模块都有。

删除：`marks.js` 的 `IDENTITY`、`launch.js` 的 `BLURBS`、`main.js` 的 `known()` 和模块数组、`shoot.mjs` 的手写清单。

约束：`src/architecture.test.js` 检查每个模块有标志、粒子形态和回火色规则；人名代号只用 Gewu Serif 子集里的字，且字面量只出现在注册表里。

## ADR-004 SVG 元素工厂只有一个

背景：铁碳、三元、奥氏体转变各写了一个 `el(name, attrs, text)`，SVG 命名空间常量写了四遍。三份在空值和数值格式上各有出入。铁碳模块还复制了一份 core 里 `plotLayout` 的坐标换算（`makeLayout`）。

决定：`src/svg.js` 导出 `SVG_NS` 和 `svgEl(name, attrs, text, digits)`。空值属性不写；`digits` 给了就把数值属性按位数写出，奥氏体转变用 2 位。铁碳的坐标换算只在 `core/fec.js` 的 `plotFrame`，`plotLayout` 在它外面加边距。

删除：三份 `el`、四处命名空间字面量、`modules/fec.js` 的 `makeLayout`。

约束：架构测试检查 `createElementNS` 和 SVG 命名空间只出现在 `svg.js`。

## ADR-005 颜色解析与混色只有一份；调色板只放有读者的数据

背景：颜色字符串的解析写了七份（导出水印、位错、启动页粒子、铁碳组织示意、铁碳色带、三元截面、core 三元），认的格式和认不出时的回退各不相同；不透明混色写了三份。`core/palette.js` 里 `PHASE_SITE` 没有读者；`UI`、`ATOM_FIXED` 只被测试读，是 `styles.css` 的快照；`FEC_FILL` 是 `FEC_SITE` 的别名；铁碳暗色填色另放在 `modules/fec.js`。

决定：`src/core/color.js` 导出 `parseColor`、`mixColor`、`withAlpha`、`rgbCss`，纯函数，core 和界面都能用。`mixColor(color, base, k)` 按 `color·k + base·(1−k)` 取整，输出六位色；这个取整顺序让所有画面与改动前逐像素一致。铁碳亮暗填色和 `fecFill`、`fecBand` 都在 `core/palette.js`。界面色和原子色的权威是 `styles.css`，快照挪进 `palette.test.js`。

删除：七份解析、三份混色、`PHASE_SITE`、`FEC_SITE` 别名。

约束：架构测试检查 `parseInt(…, 16)`、`rgba?\(` 正则和六位十六进制正则只出现在 `core/color.js`。

## ADR-006 分层由 lint 执行

背景：仓库没有 lint。本轮改动里漏了一次导入，单元测试没有覆盖到那条路径，只能靠截图发现。分层只是约定：core 是纯计算、模块之间不互相引用，都没有检查。

决定：ESLint 9 平面配置（`eslint.config.js`）。规则取 `recommended`，加三层引用约束：

- `src/core`：不用 `window`、`document` 等 DOM 全局，不引 core 以外的文件，不引 three。
- `src/modules`：不引壳层（`main`、`registry`、`launch*`），模块之间不互相引用（铁碳引自己的组织示意 `fec-micro` 除外）。
- 公共基础（`scene`、`svg`、`theme`、`ui`、`export`、`marks`）：不引具体模块和壳层。

`npm run lint` 进 `npm run check` 的第一步。`.github/workflows/check.yml` 在推送和合并请求上跑 lint、`npm test` 和构建；截图对照依赖本机字体，不进 CI。

清理：lint 查出的死代码一并删掉。`core/structures.js` 的 C60 找环里有一段算了 `w` 和 `best` 却从不读的循环；`core/ternary.js` 两个没读的局部量；两个没用的导入；测试文件里没有被调用、也不含断言的辅助函数和导入。`ui.js` 字符类里单独的 U+0305 是有意的，就地注明。

## ADR-007 设计变量只有 styles.css 一个出处

背景：模块读设计变量时在 `cssVar('--x')` 后面写一个十六进制回退色，共 33 处，另有几处在两个变量之间回退。这些回退在浏览器里走不到（样式表总在），却是设计令牌的第二份抄本，而且有的抄错了：`--muted` 回退成墨色，`--octa` 回退成铜色。晶面模块的坐标轴还为回退各带一对亮暗色。

决定：`cssVar(name)` 直接用。缺了变量是样式表的错，应在样式表里补，不在 JS 里兜。真有语义的回退保留：典型结构里没有专属色的元素用 `--muted`，导出时 SVG 没有底色就用 `--stage`。

删除：33 处回退色、晶面坐标轴的亮暗色对、只为回退而算的 `dark` 局部量。

约束：架构测试检查 `cssVar(…) || '#…'` 和 `cssVar(…) || (…)` 不再出现。

## ADR-008 ui.js 只管画面工具按钮；指数记号单独成块

背景：`ui.js` 同时放画面右上角的工具按钮、指数输入的归一与报错、上横线换字，还有一个没人调用、靠查 `#export` 去点顶栏按钮的 `exportPng`。

决定：`src/ui.js` 只留 `tool` 和 `stageTools`。`src/notation.js` 放 `showBars`、`normalizeIndexText`、`explainIndexError`。

删除：`exportPng`。

## ADR-009 模块生命周期契约；样式只有 styles.css

背景：壳层换模块时先调 `destroy()`，再清空 `stage` 和 `side`；可是每个模块的 `destroy()` 也逐个移除自己往 `stage` 里放的图名牌、工具、图例，再清空 `side`，同一件事做两遍。壳层给 `mount` 传第三个参数 `{ themeNow }`，没有模块读。点阵与间隙、更新日志在运行时往 `<head>` 塞一段样式表，其余样式都在 `styles.css`，两套做法并存。

决定：`mount(stage, side)` 返回 `{ destroy?, capture? }`。`stage` 和 `side` 归壳层所有，由壳层清空；`destroy()` 只释放监听、计时器、观察器和 GPU 资源。这条契约写在 `main.js` 调用处。两段运行时样式表搬到 `styles.css` 末尾，层叠顺序与原先注入到 `<head>` 末尾时相同。

删除：八个模块 `destroy()` 里 31 行 DOM 移除；`mount` 的第三个参数；两段运行时样式表注入。更新日志保留一个空的 `destroy()`，旧测试直接调用它。

约束：架构测试检查源码里不出现 `createElement('style')` 和 `document.head.append…`。

## ADR-010 明暗存储键是对外契约

背景：明暗偏好存在用户浏览器的 `lattice-bench-theme` 里。`index.html` 首帧前的内联脚本和 `theme.js` 各写一遍这个键，内联脚本不能 import。

决定：键名不改（改了会丢掉所有用户记住的明暗）。`theme.js` 导出 `THEME_KEY`；架构测试检查 `index.html` 的内联脚本读的是同一个键。README 里写错的水印字（「材格志」）改成代码实际写的「格物」。

## ADR-011 长审计显式开启

背景：两个测试文件按 `process.env.npm_lifecycle_event` 是不是 `test` 决定跑不跑 5151 点长审计，测试行为取决于 npm 脚本的名字。`npm run audit` 只带了 `ternary-audit.test.js`，有限互溶模型的 5151 点审计在 `npm test`、`npm run audit` 下都不跑，只有直接敲 `npx vitest` 才跑到。

决定：长审计只在 `vitest --mode audit` 下跑，测试里读 `import.meta.env.MODE`。`npm run audit` 带上这两个文件。`--mode` 不靠 shell 环境变量写法，Windows 上同样可用。

约束：架构测试检查测试文件不再读 `npm_lifecycle_event`。

## ADR-012 导出即接口：没人用的不导出，没人调的删掉

背景：core 和模块里有 36 个导出在别的文件里没有读者（测试和 qa 脚本也算读者）。其中 8 个连本文件里也没人调用，是死代码：`crystal.js` 的 `directionEnds`、`drawDirection`、`drawPlane`、`randomIndices`、`idealCoverA`，`dislocation.js` 的 `sameStep`，`geom.js` 的 `minImageDelta`，`ternary.js` 的 `openSegmentsCross`。其余只在本文件内用，导出只是把内部细节挂到了接口上。

决定：删掉 8 个死函数；其余 28 个去掉 `export`。

约束：架构测试检查 `src` 里每个导出都在别的文件（含测试、qa 脚本、`run-audit.mjs`）出现。

## ADR-013 样式表里不留没有读者的规则

背景：`styles.css` 有 152 个类、91 个变量。`.lbl`、`.lead`、`.stage-empty` 三个类和 `--nav-min` 变量没有任何读者。`--ray`、`--motion` 在 DESIGN.md 登记为设计色，图上暂时没有元素用，调色快照测试锁着它们的色值。

决定：删去三个类和 `--nav-min`。`--ray`、`--motion` 起初保留待确认（P7），维护者同意后也删了，架构测试不再留例外。

约束：架构测试检查每个类名、每个变量都在 JS、`index.html` 或 `var()` 里出现；按前缀拼出来的名字（`lat-swatch-${kind}`、`--atom-${el}`、`--h${i}`）按前缀认。

## ADR-014 大绘制函数按图层拆开；拆之前先有交互测试和逐元素对照

背景：奥氏体转变模块的 `draw()` 有 530 行，坐标框、等温曲线、连续冷却、保温折线、转变量小图、组织标注牌、控制点全在一个闭包里，共用二十多个局部量。这个模块不在截图对照里，界面行为没有任何测试。

决定：
- 先补测试：`qa/shell-lib.mjs` 的 `startApp` 是浏览器测试的公共夹具（铁碳接缝测试一并迁过去），`ttt.interact.test.js` 在真浏览器里按 core 的结论检查预设、模式切换、参考冷速和复位。
- 再拆：一次重画先建一支「笔」（`makePen`：布局、配色、写 SVG 的助手），各图层是模块级函数 `drawFrame`、`drawIsoCurves`、`drawCooling`、`drawHold`、`drawStrip`、`drawOutcomeCard`、`drawKnob`，只从笔和状态取数据，返回下一层要用的结果。`draw()` 剩二十几行，只排顺序、回填侧栏。纯函数（`path`、`isoLine`、`dominantTone` 等）移出闭包。
- 验证：同一串 20 步操作（预设、拖动、切模式、参考线、复位、暗场、窄屏）在改动前后逐步比较 `#stage` 与 `#side` 的完整 HTML，完全一致。
- 这套对照做成了仓库里的工具 `qa/refactor-ab.mjs`（`npm run ab -- <脚本> [--base <提交>] [--pixels]`）：基准提交检出到临时 worktree，页面的随机数和时间固定，逐步比 HTML，三维模块再比像素。每个模块都有脚本。以后做不该改变行为的重构，提交前跑它。

这是 P8 的第一步。其余大模块按同样做法：先补交互测试，再在逐元素对照下拆。

## ADR-015 函数长度有上限，只降不升

背景：拆完几个最大的绘制函数后，剩下的长函数分两类：一类是模块 `mount` 里塞着整段侧栏 HTML 模板，一类是确实做一件事但写得长的布局函数。没有约束时它们会再长回去。

决定：
- 架构测试用 ESLint 的解析器 `espree`（已列为开发依赖）量每个函数「自身」的行数，嵌套函数各算各的。上限写在测试里，现为 185，只降不升。
- 侧栏的 HTML 骨架放在模块顶层：只用常量的写成 `SIDEBAR_HTML`，要用初始设定的写成 `sidebarHtml(初值)`（位错、点阵）。`mount` 里只留接线。八个模块都按这个写。模板文字原样保留，侧栏 DOM 逐字不变。
- 三元投影图的四段标注避让共用 `labelBoard()`（`boxOf`、`free`、`fits`、`reserve`、`pick`），删掉两份一模一样的候选位置循环。

不合并的：铁碳窄屏排字的 `narrowBoxesHit`（带容差的 `{x, y, w, h}`）、core 三元标注的间距判定，与 `labelBoard` 的框形和判定规则不同，各自保留（任务池 X5）。

## ADR-016 三元 core 按层分文件

背景：`core/ternary.js` 4300 行，几何、模型规格、相区构造、立体壳、垂直截面、杠杆与冷却、标注排布、配色按历史顺序交错排列。声明之间没有互相递归（274 个顶层声明的引用图无环），但按行号切开会处处成环。所有缓存由 `clearTernaryCaches` 逐个点名清空，其中 `regionHint` 还是模块级 `let`，拆文件后别的文件无法给它赋值。

决定：
- 缓存统一从 `core/memo.js` 的 `memo()` 领，`clearMemos()` 一起清空；`regionHint` 改为缓存里的一项。
- 按依赖分八层，每层一个文件，下层不引上层：`ternary-geometry`（成分几何）→ `ternary-models`（规格与可调温度）→ `ternary-regions`（相区多边形、`horizontal`、`regionAt`）→ `ternary-volumes`（立体壳）→ `ternary-vertical`（垂直截面）→ `ternary-amounts`（杠杆与冷却）→ `ternary-labels`（平面图标注排布）→ `ternary-style`（配色线型）。分层由脚本按引用图算出：先按主题归位，再把被下层用到的声明往下推，直到没有向上的引用。
- 声明连同前面的注释原样搬动，顺序不变；只给兄弟文件要用的声明补 `export`。
- `core/ternary.js` 只剩公开接口：逐个列出原来公开的名字，从各层转出。模块和测试照旧从它取，内部名字不外露。

验证：全部单元测试、三元全量审计（22 项）通过；三元平面 63 步、立体 55 步（含像素）改动前后完全一致，相区 id 等生成顺序相关的值也没变。

约束：架构测试检查三元各层只引下层、`ternary.js` 只有转出语句；引用无环检查照旧覆盖。

## ADR-017 三元模块按画面分文件，取色不靠隐藏全局

背景：`modules/ternary.js` 约 3000 行，几乎全在一个 `mount` 闭包里：侧栏、平面画面、立体画面共用闭包变量。填色函数 `paintOf` 读一个模块级 `paintModel`，由 `render()` 顺手改写，取色结果取决于上一次渲染。

决定：
- `paintOf(name, modelId)`：调用方传自己手里的模型 id，删掉隐藏全局。
- 文件按画面分：`ternary-common.js`（取色、坐标、标注避让、三维视图、截面缓存、给测试的格式化函数）← `ternary-flat.js`（平面画面工厂 `flatPainter`）、`ternary-space.js`（立体画面工厂 `spacePainter`）← `ternary.js`（侧栏与接线）。工厂只收它用到的东西：状态、画布、图例和一个小的共享对象；立体画面独占 `root`，对外只回答 `isDrawn()` 和 `pickRegion(raycaster)`。
- lint 约定推广：一个模块可拆成同名前缀的几个文件（`fec.js` + `fec-micro.js`，`ternary.js` + `ternary-*.js`），只有同一家的文件能互相引用。

验证：每一步之后跑 `npm run ab -- ternary` 与 `npm run ab -- ternary-space --pixels`，63 步与 55 步完全一致。

## ADR-018 三元模型是不可变的值，温度跟着模型走

背景：三元模型的温度是全局可变状态。`setModelTemps` 原地改 `INSOL_SPEC`、`LIM_SPEC` 两个规格对象和 `MODELS` 里的模型对象，匀晶熔点在 `ternary-iso.js` 的模块级 `ISO_MELT` 里由 `setIsoMelt` 改写。core 函数的结果取决于之前谁调过 `setModelTemps`，测试要在 `afterEach` 里逐个复位；缓存键只有模型 id，正确性靠改温度时清缓存。维护者批准改动，包括改写相关旧断言。

决定：
- 模型是冻结的值。共晶模型带 `spec`，匀晶模型带 `melt`，还有由 id 和温度拼成的 `key`。`modelById(id)` 永远给默认模型。
- `withTemps(model, patch, changedKey)` 在规格副本上做原来的计算，返回新模型，原模型不动。`modelTemps(model)`、`isDefaultTemps(model)` 改为收模型。删去 `setModelTemps`、`resetModelTemps`、`getModelTemps`、`temperatureSpec`、`setIsoMelt`、`resetIsoMelt`、`ISO_MELT`。
- core 读规格一律从 `model.spec` / `model.melt` 取；匀晶函数把熔点作为第一个参数（`isoPolygons(melt, T)` 等），调熔点的约束成了纯函数 `nextIsoMelt`。
- 缓存键用 `model.key`，不同温度的结果互不串。`withTemps` 仍清缓存，那只是控制内存，正确性不靠它。
- 界面在 `state.models` 里存每个模型的当前值，`currentModel(state)` 取出，`setTemps` 换成新模型；恢复默认就是重新取 `modelById`。
- 顺带修正 lint 配置：core 不再继承浏览器全局（`globals.browser` 里有 `model`、`name` 这类常用词，会让写错的变量名逃过 `no-undef`）。这次就靠它抓到一处漏传 `model` 的错误。

验证：全部单元测试与三元全量审计通过；新的 `ternary-temps` 对照脚本（三个模型调熔点后看各个画面、换模型再换回、恢复默认）与原有三元脚本逐步一致，立体画面含像素。

约束：架构测试检查 core 没有新增模块级 `let`（现有四个逐个放行并写明理由），且温度相关的旧全局接口不再出现。

## ADR-019 「可能半截」的输入统一返回 null

背景：垂直截面的两端成分 `ends(state)` 在三项之和不是 100 时抛错，四个调用方各自 `try` 包住；投影图和侧栏那两处把一大段绘图与截面计算一起包了进去，那段代码里真出了 bug 也会被静默吞掉。合金成分 `alloyW(state)` 早就是返回 `null` 的写法，两种做法并存。

决定：`ends(state)` 与 `alloyW(state)` 一样，在唯一的地方把输入校验错误变成 `null`；调用方判断 `null` 后跳过，不再用 `try` 包住别的代码。core 的输入校验仍然抛带说明的错，由界面就近显示。

验证：`npm run ab -- ternary` 加了「端点不合法」的几步，68 步逐步一致，没有页面报错。

同时把对外契约集中到 `src/contracts.test.js`：地址栏 hash、明暗存储键名、导出文件名格式、部署缓存头。

## ADR-020 只用原创设计，不对齐外站

背景：早期初稿以某外站为视觉参考，修复清单要求按它对齐配色、三元预设温度和显示逻辑，注释和测试名里也写着「原站」。这和 CLAUDE.md「只用原创界面与文案」冲突。

决定（维护者，2026-12-03）：只用原创设计。知识按课本和权威来源，界面、配色、布局、预设值自己定，不再以外站为对照。仓库里没有外站代码；已有的颜色、数值、朝向作为本站自己的取值保留，注释和测试名不再提外站。
