<div align="center">

# 格物

**材料科学基础 · 交互图解**

八个可以动手操作、数值可以核对的材科基教学模型，打开浏览器就能用。

[![check](https://github.com/duongxuanyen680-bit/gewu-mse-tools/actions/workflows/check.yml/badge.svg)](https://github.com/duongxuanyen680-bit/gewu-mse-tools/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0e7466.svg)](LICENSE)
[![在线使用](https://img.shields.io/badge/在线使用-mse--tools.pages.dev-b8532c.svg)](https://mse-tools.pages.dev)
![纯前端](https://img.shields.io/badge/后端-无-38414d.svg)

[**在线使用**](https://mse-tools.pages.dev) · [模块一览](#模块一览) · [本地运行](#本地运行) · [计算口径](#计算口径) · [参与开发](#参与开发)

<img src="docs/media/demo.gif" alt="演示：铁碳相图拖动含碳量、旋转晶面晶胞、三元相图等温截面降温" width="860" />

</div>

## 这是什么

「格物」是一个面向**《材料科学基础》课程**的教学网站（对外称「材科基教学网站」）。它把课本里最难靠静态插图讲清楚的内容——晶面晶向、极射投影、铁碳相图、位错交割、三元相图、过冷奥氏体转变等——做成可以旋转、拖动、输入参数的交互模型。

适合谁用：

- **学生**：预习、复习时自己动手试——输入米勒指数看晶面，拖动含碳量看杠杆，切换温度看三元截面怎么变。
- **教师**：课堂上直接投屏演示，一键导出带水印的高清 PNG 放进讲义。

和一般的演示动画不同，格物坚持三件事：

| | |
| --- | --- |
| 🧮 **数值可核对** | 每个读数都由几何或相图数据实时算出，而不是画好的示意图；与课本相关的专业判断都有出处，算法口径写在[下文](#计算口径)。 |
| 🔒 **纯本地、零门槛** | 纯静态站：没有账号、没有后端、没有网络请求，所有计算在你的浏览器里完成。唯一存下的是明暗主题偏好。 |
| ✅ **有测试兜底** | 核心计算全部是纯函数并有单元测试；三元相图另有全量审计；界面用截图像素对照做回归检查。 |

## 模块一览

| 模块 | 在线打开 | 能做什么 |
| --- | --- | --- |
| 晶面与晶向 | [`#crystal`](https://mse-tools.pages.dev/#crystal) | 输入米勒指数，在立方与六方晶胞中绘出晶面和晶向，并以识图训练自测。 |
| 极射投影 | [`#stereo`](https://mse-tools.pages.dev/#stereo) | (001) 标准极射投影。在参考球与投影面上观察极点、晶带、夹角和 FCC 滑移系。 |
| 铁碳相图 | [`#fe-c`](https://mse-tools.pages.dev/#fe-c) | 选定含碳量，从液相冷至室温，核对各相区杠杆与室温平衡组织。 |
| 典型结构 | [`#structures`](https://mse-tools.pages.dev/#structures) | 典型共价与离子晶体结构，旋转晶胞观察空间点阵、配位多面体与近邻键合。 |
| 点阵与间隙 | [`#lattice`](https://mse-tools.pages.dev/#lattice) | BCC、FCC 与 HCP 点阵，独立切换阵点、八面体/四面体间隙与密排面方向。 |
| 位错交割 | [`#dislocation`](https://mse-tools.pages.dev/#dislocation) | 两条位错交割，拖动进度观察台阶属于扭折还是割阶及其滑移阻力。 |
| 三元相图 | [`#ternary`](https://mse-tools.pages.dev/#ternary) | 三元共晶与三元匀晶相图，同步对照立体模型、等温截面、垂直截面与液相面投影。 |
| 奥氏体转变 | [`#ttt`](https://mse-tools.pages.dev/#ttt) | 共析钢等温转变（TTT）与连续冷却转变（CCT）图，观察保温与冷速对室温组织的影响。 |

模块清单的唯一出处是 [`src/registry.js`](src/registry.js)；每次改动记录在站内「更新日志」页。

## 截图

<table>
  <tr>
    <td><img src="qa/verify-baseline/crystal-light.png" alt="晶面与晶向" /></td>
    <td><img src="qa/verify-baseline/stereo-light.png" alt="极射投影" /></td>
  </tr>
  <tr>
    <td align="center">晶面与晶向</td>
    <td align="center">极射投影</td>
  </tr>
  <tr>
    <td><img src="qa/verify-baseline/structures-light.png" alt="典型结构" /></td>
    <td><img src="qa/verify-baseline/lattice-light.png" alt="点阵与间隙" /></td>
  </tr>
  <tr>
    <td align="center">典型结构</td>
    <td align="center">点阵与间隙</td>
  </tr>
  <tr>
    <td><img src="qa/verify-baseline/dislocation-light.png" alt="位错交割" /></td>
    <td><img src="qa/verify-baseline/ternary-space-light.png" alt="三元相图" /></td>
  </tr>
  <tr>
    <td align="center">位错交割</td>
    <td align="center">三元相图（立体）</td>
  </tr>
</table>

<details>
<summary>暗色主题</summary>

<img src="qa/verify-baseline/fec-dark.png" alt="铁碳相图（暗色）" width="860" />

</details>

## 使用小贴士

- **直达模块**：地址栏 `#` 后面写模块名即可，例如 `https://mse-tools.pages.dev/#ternary`。空的或无法识别的 hash 会打开「晶面与晶向」。
- **键盘切换**：`←` / `→` 切换上一个、下一个模块（输入框聚焦时不切换）。
- **明暗主题**：第一次跟随系统设置，手动切换后会记住。
- **导出图片**：顶栏「导出 PNG」输出两倍分辨率的画面，自动带图名牌、图例和「格物」水印。
- **屏幕尺寸**：桌面宽度下页面锁定在一屏内；窄于 768px 时控制区移到画面下方，手机上也能用。

## 本地运行

需要 Node.js 20 或更高版本。

```bash
git clone https://github.com/duongxuanyen680-bit/gewu-mse-tools.git
```

```bash
cd gewu-mse-tools
```

```bash
npm ci
```

```bash
npm run dev
```

然后在浏览器里打开终端给出的地址。构建静态产物用 `npm run build`（输出到 `dist/`），`npm run preview` 可以预览构建结果。

## 技术栈

| 方面 | 方案 |
| --- | --- |
| 构建 | [Vite](https://vite.dev) 6，产出纯静态文件，托管在 Cloudflare Pages |
| 三维 | [three.js](https://threejs.org)，按需渲染（只在拖动时逐帧绘制） |
| 二维图 | 手写 SVG |
| 样式 | 单个 `styles.css`，CSS 变量实现明暗两套主题 |
| 测试 | Vitest + happy-dom；Playwright + pixelmatch 做截图回归 |
| 静态检查 | ESLint 9，同时执行分层约束 |

运行时唯一的依赖是 three.js。

```
src/
├── main.js          壳层：导航、主题、按需载入模块
├── registry.js      模块清单（唯一出处）
├── launch*.js       启动页与粒子云
├── export.js        导出 PNG
├── scene.js svg.js theme.js ui.js notation.js marks.js   公共基础
├── modules/         各教学模块的界面（侧栏 + 画面）
└── core/            纯计算：几何、晶体学、相图、动力学、颜色（不碰 DOM）
```

依赖只朝下走：`core` 不碰 DOM，模块之间互不引用，公共基础不认识具体模块。这些边界由 `npm run lint` 和 `src/architecture.test.js` 强制执行。完整架构见 [`docs/architecture/MAP.md`](docs/architecture/MAP.md)，决策记录见 [`docs/architecture/ADR.md`](docs/architecture/ADR.md)，视觉规范见 [`DESIGN.md`](DESIGN.md)。

## 计算口径

格物的目标是「数值可以核对」，因此这里写明每个模块算的是什么、在哪里做了简化。

<details>
<summary><b>晶面与晶向</b></summary>

立方指数约成互质整数，六方用四指数。面间距由晶格几何给出，晶面和晶胞的交线是凸多边形。

</details>

<details>
<summary><b>极射投影</b></summary>

只画上半球。极点半径由极角决定，晶带大圆按指定方向生成。

</details>

<details>
<summary><b>铁碳相图</b></summary>

只画亚稳系。液相线 BC、CD 和溶解度曲线 GS、ES 按图 7.50 弯过特征点。书上画直的边界保持直线，包括 JE、包晶/共晶/共析水平线和渗碳体边。共析、共晶、渗碳体和铁素体的含碳量按第 4 版相图上的读数。

室温杠杆用铁素体 0.0008% 和渗碳体 6.69%。两相区里的杠杆用该温度下曲线的交点。珠光体里两相的质量分数按杠杆算出后再显示一位小数。不画石墨系虚线，也不画磁转变线。

</details>

<details>
<summary><b>典型结构</b></summary>

配位数统计相邻晶胞里的原子。金属和离子的近邻用最短距离的一个小倍数截断。能由几何确定的键角按几何算。课本没有单列的长度只用于把图形摆出来，侧栏会说明。

</details>

<details>
<summary><b>点阵与间隙</b></summary>

配位数、半径比和密排面由硬球几何推出。六方密堆的空隙位置按 (0,0,0) 和 (2/3,1/3,1/2) 这一套原子。

</details>

<details>
<summary><b>位错交割</b></summary>

台阶等于对方的柏氏矢量。台阶沿位错线或长度可忽略时线形不变。落在滑移面内是扭折，离开滑移面是割阶。能否滑移按台阶和宿主柏氏矢量的夹角标记。

</details>

<details>
<summary><b>三元相图</b></summary>

三种示意模型：固态互不溶三元共晶、固态有限互溶三元共晶、三元匀晶。温度归一化到 0–1，组元熔点可调，二元与三元共晶点由熔点推出。

在等边三角形上读三组元成分。立体、等温截面、垂直截面和投影共用同一套相区判定，因此四种视图始终一致。垂直截面只给温度和相区名。冷却顺序用重心法则或杠杆定律，默认合金不是课本里的数值例题。

</details>

<details>
<summary><b>奥氏体转变</b></summary>

对象是共析碳钢（w(C) ≈ 0.77%）。等温转变的开始（1%）与终了（99%）曲线按温度取点插值，马氏体转变量按 Koistinen–Marburger 关系计算。连续冷却时珠光体转变止于 K 线（500 °C），共析碳钢连续冷却不出贝氏体。取点和出处见 [`qa/ttt-check.md`](qa/ttt-check.md)。

</details>

### 已知限制

- 铁碳相界在两个特征点之间是直线，没有按曲线描点。
- 硅氧四面体的 0.160 nm 是课本第 2 章写出的硅氧平均距离，键角来自四面体几何。页面不写石墨层间距、面内碳碳距离、尖晶石氧参数和刚玉的两条铝氧距离。
- 金红石的空间群，课本提取稿作 P(4/m)nm，疑丢下标 2；页面采用标准写法 P4₂/mnm（No. 136）。
- 三元相图：立体图上的液相面是高度场的平滑采样；三相三角形的边、四相平面、杠杆和浓度三角形的边是直线；有限互溶在共晶温度以上的谷线仍是直线；三元匀晶按理想溶液处理，液相、固相等温线是直线；课本第 8.3 节的实际合金没有收入。

发现数值或表述与课本不符？欢迎[提交 Issue](https://github.com/duongxuanyen680-bit/gewu-mse-tools/issues)，并注明课本版本与页码。

## 参与开发

### 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动本地开发服务器 |
| `npm run lint` | ESLint：分层约束、未定义标识符、无用导入 |
| `npm test` | 单元测试与架构约束（CI 也跑这一步） |
| `npm run audit` | 三元相图全量审计，耗时数分钟，各模型问题条数只减不增（预算在 `src/core/ternary-audit.test.js`） |
| `npm run verify` | 截图回归：启动开发服务器，用本机 Chrome 截图并与 `qa/verify-baseline/` 逐像素比较 |
| `npm run ab -- <脚本>` | 重构前后对照：逐步比较两个提交下的页面 HTML，说明见 `qa/refactor-ab.mjs` 开头 |
| `npm run qa` | 把每个模块的亮色和暗色画面存为截图 |
| `npm run check` | lint + test + build + verify 一次跑完 |
| `npm run build` | 构建到 `dist/` |

<details>
<summary>截图回归（<code>npm run verify</code>）详细说明</summary>

`npm run verify` 在 `127.0.0.1:5260` 启动开发服务器，用本机 Chrome 打开各模块，截下默认画面和几处真实操作，再与 `qa/verify-baseline/` 里的基准图比较像素。结束时只关闭它自己启动的服务器和浏览器；端口已被占用时直接退出，不会结束别人的进程。

- 默认只比较、不写基准。重拍基准：`npm run verify -- --update`。
- 只跑一个模块：`npm run verify -- --only crystal`。模块名为 `crystal`、`stereo`、`fe-c`、`structures`、`lattice`、`dislocation`、`ternary`、`ttt`、`shell`。
- 某项超过该模块阈值即失败，退出码非 0。报告写在 `qa/verify-out/report.md` 与 `report.json`，失败项附实际图、基准图和差异图。`qa/verify-out/` 不提交。

基准图是在维护者本机按其字体拍的，换一台机器在文字处必然有差异，所以 CI 不跑这一步。

</details>

### 约定

- 已有测试锁定的行为不随意改动；旧断言不改也不删。
- 提交里不出现 `.skip`、`.only`、`console.log`。
- 截图基准只在确认过的合并之后统一重拍。
- 课本相关的专业判断要有出处；课本原文不放进仓库。

`npm run build` 的产物 `dist/` 是纯静态文件，放到任何静态托管都能用。线上站点由维护者部署在 Cloudflare Pages。

## 许可证

[MIT](LICENSE) © 2026 格物（材科基教学网站）作者
