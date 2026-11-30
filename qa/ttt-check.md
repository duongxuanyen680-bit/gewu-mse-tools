# 奥氏体转变（TTT / CCT）数据核对

模块：`src/core/ttt.js`、`src/modules/ttt.js`。对象：共析碳钢，w(C) ≈ 0.77%。

## 已有出处

| 内容 | 取值 | 出处 |
| --- | --- | --- |
| 马氏体转变量 Koistinen–Marburger | f = 1 − exp(−0.011 (Ms − T)) | Cambridge MAP 程序说明 https://www.phase-trans.msm.cam.ac.uk/map/steel/subs/mart2-b.html |
| 由等温数据推连续冷却：Scheil 叠加法则 | 逐段累加等温动力学 | NPTEL https://archive.nptel.ac.in/content/storage2/courses/113101003/parts/partVI/module2/1.7.html ；Cambridge MAP https://brearley.msm.cam.ac.uk/map/steel/subs/ttttocctlinear.html |

## 尚未核对（2026-11-17 网上没查到可引用的数值）

这些是按教材图的常见画法暂定的，上线前要对着教材原图或 ASM / US Steel 图册逐项核对：

- `ISO` 表里各温度的转变开始、终了时间（鼻尖 550°C、约 1 s）。
- A₁ = 727°C、Ms = 230°C、Mf = −50°C。
- 产物的温度分界：珠光体 A₁–650、索氏体 650–600、屈氏体 600–550、上贝氏体 550–350、下贝氏体 350–Ms。
- K 线温度 `T_STOP` = 500°C（2026-11-23 由 450 改来：450 时鼻尖以下 Ps、Pf 跑到 TTT 开始、终了线左侧；500 时整条 CCT 在 TTT 右侧。CCT 线应比等温线稍晚、稍低，见 NPTEL https://archive.nptel.ac.in/content/storage2/courses/113104059/lecture36/36_5.htm 。具体温度仍待对教材原图）。
- 炉冷、空冷、油冷、水冷四个预设的冷却速度（0.05、2、40、600 °C/s）只为落在教材说的四种结果上，不代表具体工件。

## 模型算出来的量（不是查来的）

- CCT 的 Ps、Pf 线：各冷却速度下叠加法则算到 1%、99% 的点。
- 上临界冷速约 121 °C/s，下临界冷速约 15 °C/s（K 线 500°C 时）（Callister 教材对共析钢常引 140 和 35 °C/s，本次未能找到可引用的网页确认）。
- 等温转变量：Avrami 方程，指数由同一温度的 1%、99% 两个时刻定出。

## 已知简化

- Ms 以下等温不再发生贝氏体转变，马氏体量只看温度。
- 连续冷却到 K 线后不出贝氏体，剩余奥氏体全部留到 Ms 以下。
