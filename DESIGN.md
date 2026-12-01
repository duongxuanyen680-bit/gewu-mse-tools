---
name: 格物
description: 材料科学基础图解：七个可动手、数值可核对的交互模型
colors:
  bright-bg: "#e6e9ed"
  bright-panel: "#f8f9fb"
  bright-panel-soft: "#eef0f4"
  bright-panel-strong: "#dde1e7"
  bright-stage: "#fbfcfd"
  bright-plot: "#f4f6f8"
  bright-ink: "#141a21"
  bright-ink-soft: "#38414d"
  bright-muted: "#56606d"
  bright-line: "#cfd5dc"
  bright-line-strong: "#a9b2bd"
  dark-bg: "#0c1016"
  dark-topbar: "#0a0d12"
  dark-panel: "#151a22"
  dark-panel-soft: "#10141b"
  dark-panel-strong: "#1e2530"
  dark-stage: "#11151c"
  dark-field: "#06080b"
  dark-ink: "#e8ebf0"
  dark-ink-soft: "#bcc4cf"
  dark-muted: "#8a94a3"
  dark-line: "#232b37"
  dark-line-strong: "#364252"
  plane-teal: "#0e7466"
  direction-copper: "#b8532c"
  on-direction: "#ffffff"
  accent-ink: "#ffffff"
  dark-plane-teal: "#5fc6b4"
  dark-direction-copper: "#e88a62"
  dark-on-direction: "#1a1410"
  dark-accent-ink: "#0b1f1b"
  temper-straw: "#a8861c"
  temper-amber: "#b06a14"
  temper-brown: "#9a4a1c"
  temper-plum: "#8c3a5a"
  temper-violet: "#6a3fa0"
  temper-indigo: "#2f4fb0"
  temper-blue: "#1f6fa8"
  temper-steel: "#3b7f8f"
  temper-slate: "#5f6b78"
  dark-temper-straw: "#f0d98a"
  dark-temper-amber: "#e0a94a"
  dark-temper-brown: "#d0824a"
  dark-temper-plum: "#c06a8a"
  dark-temper-violet: "#a07ad8"
  dark-temper-indigo: "#6f8ae8"
  dark-temper-blue: "#58a6e0"
  dark-temper-steel: "#8fc4d4"
  dark-temper-slate: "#b3bdc8"
  ray-rose: "#d94f79"
  structure-blue: "#176d89"
  octa-ochre: "#b87418"
  tetra-violet: "#7c5ac5"
  pack-plane: "#3f8f83"
  pack-dir: "#2f70b7"
  kink-gold: "#a8790f"
  jog-violet: "#7c5ac5"
typography:
  display:
    fontFamily: "Gewu Serif, Noto Serif SC, Noto Serif CJK SC, Songti SC, STSong, serif"
    fontSize: "clamp(120px, min(40vh, 18vw), 380px)"
    fontWeight: 600
    lineHeight: 0.98
  headline:
    fontFamily: "Gewu Serif, Noto Serif SC, Noto Serif CJK SC, Songti SC, STSong, serif"
    fontSize: "36px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "0.2em"
  brand:
    fontFamily: "Gewu Serif, Noto Serif SC, Noto Serif CJK SC, Songti SC, STSong, serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.3em"
  title:
    fontFamily: "PingFang SC, HarmonyOS Sans SC, MiSans, Microsoft YaHei UI, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.25
  plate-title:
    fontFamily: "PingFang SC, HarmonyOS Sans SC, MiSans, Microsoft YaHei UI, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 650
    lineHeight: 1.2
  prose:
    fontFamily: "Iowan Old Style, Palatino Linotype, Palatino, Noto Serif SC, Noto Serif CJK SC, Songti SC, STSong, SimSun, serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.75
  body:
    fontFamily: "PingFang SC, HarmonyOS Sans SC, MiSans, Microsoft YaHei UI, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.55
  readout:
    fontFamily: "PingFang SC, HarmonyOS Sans SC, MiSans, Microsoft YaHei UI, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "0.01em"
  label:
    fontFamily: "PingFang SC, HarmonyOS Sans SC, MiSans, Microsoft YaHei UI, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.3
  tab:
    fontFamily: "PingFang SC, HarmonyOS Sans SC, MiSans, Microsoft YaHei UI, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.2
  tech:
    fontFamily: "Bahnschrift, DIN Alternate, D-DIN, Barlow, Roboto Condensed, PingFang SC, Microsoft YaHei UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    fontFeature: "tnum"
  hint:
    fontFamily: "PingFang SC, HarmonyOS Sans SC, MiSans, Microsoft YaHei UI, Microsoft YaHei, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  shell: "2px"
  kbd: "4px"
  pill: "99px"
  disc: "50%"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  side-gap: "16px"
  side-pad: "20px"
  ctrl-min: "36px"
  input-min: "40px"
  topbar-h: "52px"
  rail-width: "76px"
  side-width: "336px"
  topbar-h-narrow: "48px"
  sticky-stage-top: "92px"
components:
  button-primary:
    backgroundColor: "{colors.bright-ink}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.shell}"
    padding: "0 14px"
    height: "40px"
  button-choice:
    backgroundColor: "{colors.bright-panel}"
    textColor: "{colors.bright-ink-soft}"
    rounded: "{rounded.shell}"
    padding: "0 13px"
    height: "36px"
  button-choice-pressed:
    backgroundColor: "{colors.bright-panel-strong}"
    textColor: "{colors.bright-ink}"
  segmented-option:
    backgroundColor: "{colors.bright-panel-strong}"
    textColor: "{colors.bright-muted}"
    rounded: "{rounded.shell}"
    height: "36px"
  segmented-option-pressed:
    backgroundColor: "{colors.bright-panel}"
    textColor: "{colors.bright-ink}"
  input-field:
    backgroundColor: "{colors.bright-stage}"
    textColor: "{colors.bright-ink}"
    rounded: "{rounded.shell}"
    padding: "0 11px"
    height: "40px"
  chip:
    backgroundColor: "{colors.bright-panel}"
    textColor: "{colors.bright-ink-soft}"
    rounded: "{rounded.shell}"
    padding: "0 10px"
    height: "32px"
  readout:
    backgroundColor: "{colors.bright-panel}"
    textColor: "{colors.bright-ink}"
    typography: "{typography.readout}"
    padding: "12px 14px"
  stage-tool:
    backgroundColor: "{colors.bright-panel}"
    textColor: "{colors.bright-ink-soft}"
    rounded: "{rounded.shell}"
    padding: "0 10px"
    height: "34px"
  rail-tab:
    textColor: "{colors.bright-muted}"
    typography: "{typography.tab}"
    rounded: "{rounded.shell}"
    padding: "6px 5px 6px 2px"
    height: "60px"
    width: "76px"
  rail-tab-current:
    backgroundColor: "{colors.bright-panel}"
    textColor: "{colors.plane-teal}"
  launch-row:
    textColor: "{colors.bright-ink}"
    padding: "18px 14px"
  launch-cta:
    backgroundColor: "{colors.direction-copper}"
    textColor: "{colors.on-direction}"
    rounded: "{rounded.shell}"
    padding: "0 24px 0 28px"
    height: "52px"
---

# Design System: 格物

## Overview

**Creative North Star: "显微镜下的明场与暗场"**

格物是一台金相显微镜的观察记录。主题不叫浅色深色，叫「明场」（冷钢灰底）和「暗场」（蓝黑底）；每个模块是一张试样，图是视场里的东西，侧栏是记录页，读数是标注。整体克制、平面、细线接缝，不用阴影分层，几乎不用圆角。色彩有两个语义主色——青绿代表「面」，铜色代表「方向」——它们和图上的数据色一样只属于图和图的控件；界面自己的颜色只有一样：回火色。

回火色是钢在 220–350 °C 回火时表面氧化膜的颜色，草黄 → 棕 → 紫 → 蓝 → 灰，九段，九个页签各占一段，排成左侧竖轨边上的一根色条。当前页签那一段点亮，其余暗着。回火色只用来认「现在在哪个模块」，从不进图。

信息密度偏高，但每个数字都要可核对。版式按「设定 → 读数 → 讲解」从上往下排；画面固定三处：图名左上、工具右上、图例贴底。启动页是一团粒子：整屏一张画布垫底，选哪个模块，粒子就排成哪个模块的形态；左边竖排巨字「格物」，中间下方是所选模块的人名、模块名和「进入」按钮，右边是七行目录。

严谨先于好看：坐标轴、关键数据点、负指数上横线、数值负号、单位、图例和读数不得为了版面删掉或弱化。文案是讲台上的老师：中文短句、陈述语气，不用 emoji、感叹号和营销语，非必要的说明文字一律删去。

**Key Characteristics:**
- 明场 / 暗场双主题，由同一组 CSS 变量驱动（`html[data-theme="dark"]` 覆写）；切换像光阑一样从按钮处圆形铺开。
- 两个语义主色：青绿 = 晶面 / 选中 / 正确，铜色 = 晶向 / 进入 / 警示。
- 回火色 `--h1`…`--h9` 经 `--heat` 认模块；模块色 `--mod` 随 `html[data-module]` 切换，控件颜色跟随它所控制的图上元素。两者各管各的。
- 界面文字一律无衬线；Gewu Serif 只写 16 个字；讲解（`.prose`、`.steps`）才用 `--serif`；读数数字用 `--tech`。
- 原创线描「标本铭牌」标志，几何按真实晶体学比例绘制，强调笔画取回火色，能一笔笔描出来。
- 2px 直角为主，1px 细线接缝，深度靠色阶而不是阴影。
- 动效只有三个词：扫入、到场、描线。

## Colors

冷钢灰与蓝黑的中性底，一对语义色（青绿 / 铜），一根回火色条认模块，其余彩色全部归数据所有。

### Primary
- **晶面青绿 Plane Teal**（`plane-teal`，暗场 `dark-plane-teal`）：晶面、焦点环、竖轨当前页签的字色、选中态、正确反馈、`::selection`。也是 `--accent` 与默认 `--mod`（晶面与晶向、三元相图用它；启动页强制为它）。

### Secondary
- **晶向铜色 Direction Copper**（`direction-copper`，暗场 `dark-direction-copper`）：晶向、错误与警示（`aria-invalid` 边框、`.callout.warn`、出错提示条、读数框 bad 状态上沿、反馈文字）、启动页唯一的「进入××」按钮。铜色上的字用 `on-direction`。极射投影与铁碳相图的 `--mod` 也取铜色。

### Tertiary：回火色（认模块，不进图）
- 明场九个值：**草黄** `temper-straw` `--h1`、**琥珀** `temper-amber` `--h2`、**棕** `temper-brown` `--h3`、**梅紫** `temper-plum` `--h4`、**紫** `temper-violet` `--h5`、**靛** `temper-indigo` `--h6`、**蓝** `temper-blue` `--h7`、**钢青** `temper-steel` `--h8`、**石板灰** `temper-slate` `--h9`。暗场各有一组提亮的值（`dark-temper-*`）。
- 顺序固定：晶面与晶向 `--h1`、极射投影 `--h2`、铁碳相图 `--h3`、典型结构 `--h4`、点阵与间隙 `--h5`、位错交割 `--h6`、三元相图 `--h7`、奥氏体转变 `--h8`、更新日志 `--h9`。启动页目录只列八个模块，底边色条用前八段。
- `--heat` 随 `html[data-module]` 取其中一个（默认 `--h1`），`--heat-ink` 是压在回火色块上的字色。只用在：竖轨色条与其点亮段、顶栏下沿束线、载入与进场扫描线、侧栏模块标志与启动页目录行标志的强调笔画（`--mark-acc`）、图名牌下沿 1px 线、启动页粒子的强调点、启动页目录选中行与底边色条。不替代 `--mod`，不上图，不做按钮或文字色。

### Tertiary：数据色（只用于图和与之对应的控件）
- **射线玫红**（`ray-rose`，`--center`）：投影射线、体心、选中极点圈。
- **结构蓝**（`structure-blue`，`--blue`）：典型结构模块的 `--mod`。
- **点阵青**（`--lattice`，明场同晶面青绿，暗场 #62d7c5）：点阵与间隙模块的 `--mod`。
- **八面体赭**（`octa-ochre`）、**四面体紫**（`tetra-violet`）：两类间隙。
- **密排面青**（`pack-plane`）、**密排方向蓝**（`pack-dir`）：密排面与密排方向。
- **扭折金**（`kink-gold`）、**割阶紫**（`jog-violet`）：位错交割；`jog-violet` 也是位错模块的 `--mod`。
- **原子色** `--atom-*`（C、Cl、Na、Cs、S、Zn、Ca、F、Ti、O、Al、Mg、Si）：只在 3D 结构里给原子着色，按元素固定，不进入界面。

### Neutral：明场（冷钢灰）
- **底 bg** #e6e9ed（同顶栏 `--topbar`）、**面板 panel** #f8f9fb、**软面板 panel-soft** #eef0f4、**强面板 panel-strong** #dde1e7。
- **画布 stage** #fbfcfd（同 `--input-bg`、`--field`）、**绘图区 plot** #f4f6f8。
- **墨 ink** #141a21、**次墨 ink-soft** #38414d、**灰 muted** #56606d。
- **细线 line** #cfd5dc、**强线 line-strong** #a9b2bd。

### Neutral：暗场（蓝黑）
- **底 bg** #0c1016、**顶栏 topbar** #0a0d12、**面板 panel** #151a22、**软面板 panel-soft** #10141b、**强面板 panel-strong** #1e2530。
- **画布 stage** #11151c、**绘图区 plot** #151a22、**输入底 input-bg** #0c1016、**启动页底 field** #06080b。
- **墨 ink** #e8ebf0、**次墨 ink-soft** #bcc4cf、**灰 muted** #8a94a3。
- **细线 line** #232b37、**强线 line-strong** #364252。

两套中性色都偏蓝，不带纸色。明场主按钮底用墨色（`--active-bg`），暗场改青绿；主按钮悬停时 `--sweep`（明场晶面青绿，暗场 #9fe3d6）自左扫入。

### Named Rules
**The 图上什么色、控件就什么色 Rule.** 控制某个图元素的滑块、开关块、按下态下划线必须取那个元素的颜色（`--mod`、`.tile` 的 `--tone`）。不得给控件另起一套装饰色，也不得用回火色代劳。

**The 两色语义 Rule.** 青绿只表示面 / 选中 / 正确，铜色只表示方向 / 进入 / 警示。两者不互换，也不拿来做纯装饰。

**The 回火只认模块 Rule.** `--h1`…`--h8` 与 `--heat` 只回答「这是哪个模块」。图里的东西、控件的选中色、正确与警示都不许用它；要表达这些，用 `--mod`、青绿或铜色。

**The 数据色不出图 Rule.** 数据色和 `--atom-*` 只出现在图和它对应的图例、开关上，不用作界面装饰、背景或品牌色。

## Typography

**Display Font:** Gewu Serif（自托管 Noto Serif SC 600 子集，回退 Noto Serif SC / Songti SC / STSong）
**Interface Font:** PingFang SC / HarmonyOS Sans SC / MiSans / 微软雅黑 UI，system-ui 兜底
**Serif Font:** `--serif`（Iowan Old Style / Palatino 配宋体），只给讲解
**Tech Font:** `--tech`（Bahnschrift 一路的 DIN 窄体，系统自带）

**Character:** 界面是无衬线，不抢图；宋体大字只给身份；讲解保留课本口吻；窄体给仪表数字。

### Hierarchy
- **Display**（Gewu Serif 600，clamp(120px, min(40vh, 19vw), 380px)，行高 0.98）：只用于启动页竖排「格／物」；窄屏改横排 clamp(72px, 24vw, 130px)。
- **Headline**（Gewu Serif 600，36px，字距 0.2em）：侧栏顶部模块人名代号（逐字浮上来）；窄屏 26px。启动页所选模块人名 clamp(44px, min(9vh, 5.4vw), 92px)，字距 0.16em；目录行人名 clamp(22px, 3.4vh, 30px)，字距 0.08em。
- **Brand**（Gewu Serif 600，24px，字距 0.3em）：顶栏「格物」；窄屏 20px，≤480px 19px。
- **Title**（无衬线 600，20px，行高 1.25）：侧栏小节标题；模块中文名降为 14px / 500 次墨色放在人名下。
- **Plate title**（无衬线 650，16px）：画面左上图名牌；窄屏 13px。
- **Prose**（`--serif` 400，14px，行高 1.75）：讲解与分步推导，课本口吻。这是除站名与人名外唯一的衬线。
- **Body**（500，14px）：按钮、输入、列表；分段与按钮 13–14px。
- **Tab**（无衬线 500，12px，行高 1.2）：竖轨页签名；当前项 600；窄屏横排 13px。
- **Readout**（650，20px）：读数主值，无衬线；`metrics` 数值 15px / 650，标签 11px。
- **Label**（600，12px）：字段名、小节名。**Hint**（11–12px，muted）：图例、注释、提示。
- **Tech**（`--tech`）：滑块数值（`.field-head output`）、得分、条形图数值、数字输入、`kbd`、提示条、载入文字（字距 0.08em）。数字用 `tabular-nums`。

### Named Rules
**The 十六字 Rule.** Gewu Serif 子集只含「格物」和八个人名代号（米勒 吴氏 奥氏 鲍林 布拉维 柏氏 吉布斯 贝氏）共 16 个字。`--display` 只用于这些字；要写别的字，必须先重新截子集，否则会回退成另一款宋体，字重和字形混排。

**The 上横线不进窄体 Rule.** Bahnschrift 不挂组合上横线 U+0304，1̄、2̄ 会丢横线。任何可能出现负指数或空间群符号的读数（含 `.readout-main`、`metrics`、极点标签）留在无衬线字体；`--tech` 只给纯数字。

**The 不写思源宋体家族名 Rule.** 字体栈不列「Source Han Serif / 思源宋体」：有的机器只装 Heavy 一档，会把整段配成特粗。

**The 记号 Rule.** 负指数用组合上横线（1̄），数值负号用 U+2212（−），不用连字符；( ) [ ] { } ⟨ ⟩ 分别表示晶面、晶向、晶面族、晶向族，不可混用。六方用四指数 (h k i l)。

## Layout

壳层是满屏应用：`#app` 占满 100vh，**52px 顶栏**（站标在左，明暗切换与导出在右，内边距 20px），其下工作区为三栏 `76px 竖轨 | minmax(300px, 336px) 侧栏 | 1fr 画面`，最后是页脚。侧栏独立滚动并带滚动阴影，画面不滚动。侧栏内边距 20px、区块间距 16px，区块内 8px；控件行间距 4–12px。

**竖轨**（`.rail` / `.nav`）：软面板底，右侧 1px 细线，九个页签（八个模块加更新日志）纵向均分，每个至少 60px：22px 标志在上、12px 页签名在下。轨的右缘是 3px 的回火色条，整根常驻 30% 不透明；上面叠一层同样的色条亮版（`.nav-ink`），用 `clip-path` 只露出当前页签那一段，换模块时 460ms 滑到新位置。当前页签：青绿字、600、面板底加 1px 内线，标志强调笔画取 `--heat`。

**页脚**：12px 灰字，左右各一个 `.hop` 链接，指向上一个与下一个模块（循环，含更新日志），带 `←` `→` 键帽；悬停时键帽向外移 3px、边框变 `--heat`。方向键切模块，焦点在侧栏或画面控件上时不响应。

画面上的位置固定：图名牌左上 12px，工具组右上 12px，图例贴底（右下或居中 `.wide`）。窄屏也只是缩小，不挪位置。侧栏顺序固定为 设定 → 读数 → 讲解；次要内容收进 `details.more`。

启动页：三栏 `auto | 1fr | 260–340px`。整屏一张 canvas 垫底，2400 个粒子；选哪个模块，粒子就重排成那个模块的形态：米勒是立方晶胞加 {111} 面，吴氏是参考球经纬线加赤道投影面，奥氏是铁碳相图相界（共析线强调），鲍林是配位八面体，布拉维是面心立方点阵，柏氏是刃型位错的多余半原子面，吉布斯是成分三角形上的液相面。普通点用 `--ink`，强调点用所选模块的回火色 `--heat`，远的点小而淡；形态左右缓慢摆动，指针带着偏一点，少动效时只画一帧静止。左栏是竖排巨字「格物」加竖排副标；中栏上面留给形态，底下是所选模块人名（`.pick-id`）、模块名（`.pick-name`）和铜色「进入××」按钮；右栏是七行目录（`.launch-index .spot`：标志、人名、模块名、箭头），选中行由该模块回火色自左扫入，字换成 `--heat-ink`。悬停或聚焦某行即选中，方向键在行间循环；没人动时每 4.2s 自动轮到下一个，一碰就停。底边一根 5px 回火色条。顶栏浮在启动页上，隐去站标、导出，下沿线透明，只留明暗切换。

断点：
- ≤1100px 且 >820px：画面工具只留图标。
- ≤820px：单栏。**顶栏 48px 吸顶**；**竖轨放平成横向滚动条，吸在顶栏下**（`top: 48px`，页签横排，标志 16px，高约 43px），回火色条挪到轨的下沿 3px，亮段改按左右裁；**画面再吸在 92px 处**，高 `clamp(280px, 46svh, 460px)`，下沿 6px 阴影；控件在下面滚，拖滑块时图一直可见。图例单行横向滚动。启动页巨字改横排，形态区高 `min(96vw, 60svh)`，目录在下面。目录行的模块名在任何宽度都显示。
- ≤820px 且高 ≤560px：取消吸顶，画面 78svh。
- ≤480px：隐藏顶栏副标，进一步收内边距。

## Elevation & Depth

整体是平面的：深度靠底 → 软面板 → 面板 → 强面板的色阶和 1px 细线，而不是阴影。顶栏、竖轨、侧栏、页脚之间一律是细线接缝。悬浮在画面上的图名牌、工具和图例用 90–92% 面板色加 `backdrop-filter: blur(8px)`，不加阴影。阴影只出现在：提示条、窄屏吸顶画面的下沿、焦点光晕，以及光学意义上的「辉光」（扫描线）。暗场给读数框和向量卡加一道极淡的青绿内上沿光。

### Shadow Vocabulary
- **浮层**（`--shadow`：明场 `0 1px 2px #141e2d0f, 0 8px 24px #141e2d14`，暗场 `0 1px 2px #00000029, 0 8px 24px #0000001f`）：提示条。暗场提示条改为 `0 0 0 1px var(--line-strong), 0 0 24px -8px var(--plane)`。
- **焦点环**（`:focus-visible` 为 `0 0 0 4px var(--focus-ring)` 加 2px 青绿轮廓；输入框 `0 0 0 3px var(--focus-ring), 0 0 14px -4px var(--plane)`）。
- **吸顶画面**（`0 6px 14px -10px var(--scroll-shade)`）：窄屏画面与下方控件分层。
- **选中下划线**（`inset 0 -2px 0 var(--mod)`）：按下的选项；列表选中项为左侧 `inset 3px 0 0 var(--mod)`。
- **扫描线辉光**（`0 0 12px 2px` 回火色 55%）：载入与进场扫描线。

### Named Rules
**The 上沿粗线 Rule.** 「这块说的是图上现在的东西」用上沿一道模块色粗线表示：读数框 2px、向量卡 3px、铭牌标志上沿色条同一记号。出错时读数框上沿改铜色。

**The 接缝不投影 Rule.** 相邻的壳层区域用 1px 细线和色阶分开；除了上面列出的三类，不为分层加阴影。

## Shapes

直角为主：壳层圆角 `--shell-radius` 2px，读数框 0，启动页「进入」按钮也是 2px。圆形只留给数据：图例色点、状态点、条形图端头（99px）。滑块游标是旋转 45° 的菱形，轨道带 10% 刻度。`kbd` 用 4px 圆角加 2px 下边。

标志是 24 格 viewBox 的线描「标本铭牌」，`stroke-linecap/linejoin: round`，主线条跟随文字色，`class="acc"` 部分取 `--mark-acc`（回火色 `--heat`），`.tint` 为 20% 填充，被挡住的棱用虚线。三档：`sm`（竖轨 22px、窄屏 16px，只留主轮廓，线宽 1.6 / 1）、`lg`（30px 以上，细节 + 0.5 细线方框 + 上沿强调色粗条，图形缩 0.74 收进框里）、`detail`（细节但不加框）。几何按真实比例：吴氏网经纬线是真圆弧、111 极点在 54.74°、铁碳共析点 S 落在 727 °C、FCC (001) 原子沿面对角线相切。站标是沿 [111] 看的体心立方晶胞。实线笔画带 `pathLength=1`（`drawable`），虚线与实心填充不带，以便描线动画。

## Components

### Buttons
- **Shape:** 直角细框（2px）。
- **Primary:** 明场墨底白字（暗场青绿底深字），高 40px，内边距 0 14px，14px；悬停时 `--sweep` 色自左扫入整块（320ms），字转 `accent-ink`。禁用 45% 不透明。
- **Choice / Export:** 面板底、细线框、次墨字，高 36px；悬停升强面板 + 强线；按下态底部 2px `--mod` 下划线。不可用时虚线框透明底。
- **Press:** 按下 `translateY(1px)`。
- **Launch CTA:** 铜底，高 52px，内边距 0 24px 0 28px，17px / 600，字距 0.06em，2px 圆角，右侧线描箭头；悬停向墨色混 14%、箭头右移 5px；焦点 3px 墨色外框。文案「进入××」随所选模块变。

### Segmented control
- 强面板色槽，3px 内衬，选项透明；选中项升为面板色 + 1px 细线 + 底部 2px `--mod` 底线，字重 600，底线从中间向两边铺开（320ms）。支持 2/3/4 列网格与 `small`（32px）。

### Chips
- **Style:** 面板底、细线框、32px 高。
- **State:** 悬停边框变 `--mod`；选中边框 `--mod`、底为 9% 模块色。

### Toggle tiles
- 两列开关块，左侧 14px 方形勾选框；开启时边框与底色取所控图元素的 `--tone`（9% 底、55% 边），勾选框填充该色。

### Inputs / Fields
- **Style:** 细线框、2px、高 40px、`tabular-nums`；指数输入并排居中。
- **Focus:** 边框变青绿 + 3px 焦点环 + 青绿柔光。
- **Error:** 边框铜色，焦点环改铜色 32%；错误说明为 11% 铜底条带。禁用为强面板底、灰字。
- **Range:** 刻度轨道 + 菱形游标，游标描边与悬停填充取 `--mod`。

### Readouts
- 上沿 2px `--mod`、细线框、0 圆角、面板底；主值 20px / 650（无衬线），次行 12px 灰。顶部可有一行 12px 灰色说明，只写数据身份（如「当前极点」「两晶面」），不写宣传语。`metrics` 为 1px 线隔开的 2–4 列表格。状态点 9px：青绿正确、铜色错误。读数变化时，上沿那道线上闪过一道光（`tick`，520ms）。

### Callout / Prose
- 讲解用 `--serif` 14px / 1.75。提示块左侧 3px `--mod`（警示为铜色），面板底。

### Navigation：竖轨
- 见 Layout。页签 hover：灰字转墨色、强面板底、标志上移 2px（260ms）。当前页签与回火色条的亮段同步。←/→ 切换模块（输入框与控件聚焦时不响应）。窄屏横向滚动，当前页签滚到居中。

### Top bar
- 站标（30px `lg`，窄屏 26px，强调笔画取 `--heat`；悬停转 120°，三次轴落回原样）+ 「格物」+ 「材料科学基础图解」（12px 灰，细线隔开，≤480px 隐藏）。下沿一道中间最亮的回火色渐变束线；换模块时束线按翻页方向自一侧展开（760ms）。右侧明暗切换（36px 方钮，月 / 日线描图标）与导出 PNG。

### Stage overlays
- **图名牌**：左上，16px / 650 标题 + 11.5px 副行，下沿 1px `--heat` 线，半透明面板 + 模糊。
- **工具**：右上，34px 高，强线框，16px 线描图标 + 12.5px 文字；按下态 `--mod` 字与边。
- **图例**：贴底，12px，10px 圆色点（点阵与间隙模块按几何形状区分阵点、间隙与密排面/方向）。
- **载入**：一道 1px 回火色扫描线自上而下扫过画面（1.4s，循环），`--tech` 字距 0.08em 的载入文字。
- **提示条**：底部居中，墨底（暗场强面板底）、左侧 3px 青绿、`--tech`；出错为铜底。

### 标本铭牌 Specimen Plate（signature）
- 竖轨页签：22px `sm` 标志。
- 侧栏模块身份：46px `lg` 铭牌（窄屏 40px）+ 36px Gewu Serif 人名 + 14px 模块名；人名 `title` 注明出处术语（如「取自米勒指数」）。
- 启动页：目录每行 26px 标志，选中行标志转 `--heat-ink`。

### 粒子云 Launch cloud（signature）
- 见 Layout。选中行：该模块回火色自左扫入（320ms），字与标志转 `--heat-ink`，箭头自左滑入。换选中项时，粒子从当前形态重排成新形态，人名与模块名换入（420ms）。进场：巨字自下而上显影（1000ms，两字相隔 140ms），目录逐行到场（620ms，每行相隔 55ms），所选名牌自下浮入（700ms），底边色条自左铺开（1200ms）。

### Motion
三个词，其余过渡一律 160ms ease（颜色、背景、边框）。缓动统一 `--ease-out`（`cubic-bezier(.16, 1, .3, 1)`）。位移一律写独立的 `translate` / `scale` / `rotate` 属性，不占 `transform`，免得顶掉元素自己的定位。

- **扫入 ＝ 选中。** 色块或底线自一侧（或中间）铺开：分段选中底线 320ms、主按钮悬停 `--sweep` 320ms、竖轨亮段 `clip-path` 滑动 460ms、启动页目录行扫入 320ms、图名牌之外的画面进场扫描 620ms。
- **到场 ＝ 换了内容。** 位移加淡入，顺着翻页方向（`--dir`）：侧栏各块依次到场 560ms（每块相隔 45ms，最多 8 块）；人名逐字浮上来 720ms（延迟 140ms，每字相隔 80ms）；画面自上而下由一道扫描线扫出（620ms），图名牌、工具、图例随后各从自己的边到位（520ms，延迟 260 / 320 / 380ms）；顶栏束线 760ms；读数上沿闪光 520ms；启动页所选人名与模块名换入 420–700ms。明暗切换用 View Transition，新主题自按钮处圆形铺开 640ms。
- **描线 ＝ 身份。** 标志一笔笔画出来：实线笔画 900ms 描出，实心点与填充 420ms 弹出（延迟 380ms），虚线 400ms 淡入（延迟 500ms）。用在侧栏模块标志；站标悬停的 120° 转动（700ms）同属此类。
- `prefers-reduced-motion: reduce` 下取消全部过渡和动画；明暗切换也不走 View Transition，直接换。

## Do's and Don'ts

### Do:
- **Do** 让控件颜色等于它控制的图元素颜色（`--mod` / `--tone`）。
- **Do** 青绿只用于面 / 选中 / 正确，铜色只用于方向 / 进入 / 警示。
- **Do** 用回火色（`--heat`）认模块：竖轨色条、顶栏束线、扫描线、标志强调笔画、图名牌下沿。
- **Do** 每个读数、坐标轴、关键数据点、图例、单位都保留；负指数用组合上横线，数值负号用 U+2212。
- **Do** 含指数或空间群的读数留在无衬线字体；`--tech` 只给纯数字，并用 `tabular-nums`。
- **Do** 用上沿模块色粗线标出「描述当前图」的块（读数框 2px、向量卡 3px、铭牌色条）。
- **Do** 画面固定版位：图名左上、工具右上、图例贴底。
- **Do** 新动效归入三个词之一（扫入、到场、描线），缓动用 `--ease-out`，位移写 `translate` / `scale` / `rotate`，并在 `prefers-reduced-motion` 下关闭。
- **Do** 新标志按 24 格、真实几何比例画，提供 `sm` 与 `lg` 两档，强调部分用 `class="acc"`。
- **Do** 所有颜色走 CSS 变量，明场与暗场两套同时补齐。

### Don't:
- **Don't** 把回火色用进图、控件选中态或正误反馈，也不替换 `--mod`。
- **Don't** 把 Gewu Serif 用在那 16 个字之外，除非先重截子集。
- **Don't** 给界面文字（按钮、页签、标签、读数）配衬线；衬线只给讲解。
- **Don't** 把 Bahnschrift / `--tech` 用在可能出现 1̄、2̄ 的文字上。
- **Don't** 用连字符代替数值负号，或混用 ( ) [ ] { } ⟨ ⟩。
- **Don't** 为了版面删掉或弱化坐标、数据点、上横线、负号、单位、图例和读数。
- **Don't** 加阴影卡片、大圆角或装饰性渐变色块；深度靠色阶和细线。
- **Don't** 把数据色或 `--atom-*` 当界面装饰色。
- **Don't** 加说明性导语、眉题、emoji、感叹号或营销语；文案是老师的短句陈述。
- **Don't** 用 `transform` 写入场位移，也不做超出三个词的装饰动效。
- **Don't** 在字体栈里写「思源宋体 / Source Han Serif」家族名。
- **Don't** 引用外部字体服务或复制其他网站的图标、样式与文字。
