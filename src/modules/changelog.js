import { markSvg } from '../marks.js';

// 新条目加在最前面。
export const CHANGELOG = [
  { date: '2026-11-30', items: [
    '位错交割：去掉运动位错扫过区域的细线外框。',
  ] },
  { date: '2026-11-29', items: [
    '启动页：中等宽度窗口（821–1080px）下，目录里恢复显示各模块名称。',
  ] },
  { date: '2026-11-28', items: [
    '典型结构：离子晶体原子重新配色，萤石的 Ca 与 F、氯化钠的 Na 与 Cl、钙钛矿的 Ca、Ti、O 和尖晶石的 Mg、Al、O 不再难以分辨。',
  ] },
  { date: '2026-11-26', items: [
    '更新日志：改为单栏时间轴，每条改动前标出所属模块；本页收起空侧栏和导出按钮；窄屏下整页滚动，不再被截断。',
  ] },
  { date: '2026-11-23', items: [
    '全站：重写各模块说明文案，统一物理与晶体学记号（°C、Ld′、Pm3̄m、R3̄c、⟨112̄0⟩，晶带轴族改用 ⟨100⟩）。',
    '晶面与晶向：负指数时坐标轴保持正向，只平移原点；六方晶面截距收在六棱柱内，并标出 a₃ 轴截点。',
    '极射投影：标准投影外圆补全对跖极点；外圈三角形对应的滑移面画在基圆内；俯视测夹角时显示夹角弧与晶带轴。',
    '铁碳相图：温度停在恒温线上时显示对应恒温转变，不再误亮相邻两相区；6.69% 在 1227°C 以上判定为液相，H、E、P 端点显示单相。',
    '典型结构：离子晶体改按离子半径画球，阴离子大于阳离子；修正金红石参考结构链接（mp-2657）。',
    '点阵与间隙：间隙小球改按真实半径比绘制，BCC 四面体间隙大于八面体间隙。',
    '位错交割：运动位错沿垂直于自身的方向前进；混合位错的割阶沿 b 滑移跟随，无需攀移；刃型与混合位错增加 ξ 与 b 的正交校验。',
    '三元相图：修正有限互溶两相区结线连续性，跨相界时相含量不再跳变；补齐固态两相区与二元边的相含量读数，成分之和恒为 100%；相区按钮仅在等温截面显示。',
    '奥氏体转变：恢复标准「马氏体分级」预设（250°C）；CCT 曲线位于 TTT 右侧并与 K 线（500°C）闭合，马氏体带止于下临界冷速。',
  ] },
  { date: '2026-11-22', items: [
    '三元相图：模型精简为固态互不溶、固态有限互溶、三元匀晶三种。',
    '三元相图：支持用侧栏滑块或在立体图中上下拖动，自定义组元熔点 TA、TB、TC 并一键恢复默认；二元共晶点 e₁、e₂、e₃ 与三元共晶点 E 的成分和温度由组元熔点推出，不再单独设定，某组元熔点降低时共晶点移向它所在的角、共晶温度下降。',
    '三元相图：重做固态有限互溶模型，拉开三条二元共晶温度，降温时三相三角形逐个出现；投影图补全液相等温线与固相单变量线。',
    '三元相图：三元匀晶新增平衡凝固演示，投影、等温截面与立体图同步画出蝴蝶线和转动结线，侧栏实时显示杠杆比例。',
    '三元相图：说明文字随当前温度同步更新，术语统一为「组元」并修正角点表述。',
  ] },
  { date: '2026-11-21', items: [
    '全站：顶栏「导出 PNG」自动包含左上角图名牌与图例，移除各模块画面内重复的导出按钮；正文最小字号提至 12px，提高链接与提示文字对比度。',
    '晶面与晶向、极射投影、位错交割：指数输入支持逗号与全角字符分隔，输错时说明具体原因（小数、负号与上横线重复、分数不完整或无法识别的字符）。',
    '晶面与晶向、位错交割、三元相图（立体）：画面左上角新增图名牌，标明当前晶面、晶向、交割类型或相图模型；位错交割补充图例。',
    '铁碳相图：侧栏读数随温度显示当前状态与两相杠杆比例；成分线悬停显示左右拖动光标，画面右上角新增「复位」。',
    '极射投影：侧栏下拉框支持选择极点及待测两极点；从求滑移系切回后自动复位视角。',
    '典型结构：侧栏下拉框支持点选原子。',
    '点阵与间隙：间隙多面体的棱改用实心细棒绘制，并叠加半透明面。',
    '三元相图：垂直截面按相区填色，点击图内任意点读取相区、成分、自由度与温度；投影图标出特征点（E、e₁ 等）与各初晶区。',
  ] },
  { date: '2026-11-20', items: [
    '位错交割：支持按滑移面 (hkl) 与柏氏矢量 [uvw] 设定两条位错并自动推导位错线方向，可选定运动位错；右上角新增立方晶胞参考，显示两滑移面截面。',
    '奥氏体转变：连续冷却图新增炉冷、空冷、油冷、水冷四条参考曲线与室温组织，珠光体区细分珠光体、索氏体与屈氏体；等温转变图新增四种典型等温处理预设。',
    '三元相图：垂直截面的 P1→P2 选线器移至读数上方，窄屏下放大字号并将图例移到图底；「拉开」支持再次点击收起。',
    '启动页：重绘粒子云形态，拉开前后景层次，鼠标移开后自动回正。',
    '全站：模块标题字体补全「贝」字，导出 PNG 水印适配明暗主题；修复晶面输入负号提前报错、铁碳输入碳含量误吸附，以及极射投影无效图层开关未置灰的问题。',
  ] },
  { date: '2026-11-17', items: [
    '奥氏体转变：新增模块，绘制共析钢等温转变图（TTT）与连续冷却转变图（CCT）；图内拖动可改等温温度、保温时间或冷速，下方同步绘制转变量曲线，侧栏给出产物与室温组织。',
    '启动页：目录加入奥氏体转变，全站共八个模块。',
  ] },
  { date: '2026-11-16', items: [
    '全站：界面重做为明场、暗场两套主题，模块导航移至左侧竖轨，各模块以回火色区分。',
    '启动页：改用粒子云交互，选中模块时粒子排成晶胞、参考球或相图等对应形态。',
    '各模块：切换模块、选项与明暗时加入扫入、到场与描线动效，系统设为减少动效时自动关闭。',
    '铁碳相图：提高各相区填色对比度；组织示意图按教材冷却组织图重绘，统一为六个晶粒的晶粒网，并调整枝晶、晶界铁素体、莱氏体与一次渗碳体形态。',
  ] },
  { date: '2026-11-15', items: [
    '晶面与晶向：六方晶系补画 a₁、a₂、a₃、c 四轴并给出四值截距；识图训练判分后按回车进下一题，答错晶面时给出截距与取倒数步骤。',
    '极射投影：指数密度默认改为稀疏，读图要点移至侧栏末尾。',
    '三元相图：等温截面与投影图统一画出合金点 O；立体图专属控件仅在立体视图显示，复位视角移至画面右上角。',
    '全站：焦点在侧栏按钮上时，方向键不再切换模块。',
  ] },
  { date: '2026-11-12', items: [
    '铁碳相图：按教材室温组织重绘示意图，涵盖块状先共析铁素体、网状二次渗碳体、晶界三次渗碳体，以及白口铸铁的莱氏体与一次渗碳体板条。',
    '铁碳相图：修正高碳过共晶白口铸铁中一次渗碳体板条重合的问题。',
  ] },
  { date: '2026-11-08', items: [
    '三元相图：补齐匀晶与固态互不溶立体图在熔点处的液相面，移除匀晶内部多余横截面与连线。',
  ] },
  { date: '2026-11-07', items: [
    '三元相图：新增三元匀晶模型，包含 L、L+α、α 三个相区；等温截面画出 L+α 区结线并在侧栏给出两端成分与杠杆比例，投影图画出凝固过程的液相与固相成分轨迹。',
  ] },
  { date: '2026-11-06', items: [
    '典型结构：收录金刚石、石墨及 CsCl、NaCl、闪锌矿、纤锌矿、萤石、钙钛矿六种离子晶体，晶胞闭合绘制并加入坐标系。',
    '典型结构：侧栏显示晶体结构、单位晶胞分子数、负离子配位多面体与配位数，点击原子显示坐标。',
  ] },
  { date: '2026-11-04', items: [
    '三元相图：固态互不溶模型拉开三个二元共晶温度，降温时直边三角形逐个出现；等温截面按教材图 8.13 重绘，液相界改为弧线并画出 L+α、L+β、L+γ 结线扇。',
    '三元相图：垂直截面支持在侧栏小三角形上拖动端点，或用「定 A/B/C」「过 A/B/C」配滑块选线。',
  ] },
  { date: '2026-11-03', items: [
    '全站：精简各模块侧栏，去掉导语与重复标签，只留读数、计算过程与读图要点。',
  ] },
  { date: '2026-11-01', items: [
    '铁碳相图：成分线圆点可上下拖动调温，靠近反应温度时自动吸附；侧栏新增温度滑块。',
    '铁碳相图：新增组织示意图，拖动时展示枝晶长大、先共析相析出，以及珠光体与莱氏体生成。',
  ] },
  { date: '2026-10-29', items: [
    '极射投影：俯视图按教材重排指数；求滑移系新增角上与边上的特殊 F，侧栏加入读图要点。',
    '启动页：改版为竖排「格物」标题与目录；模块导航末尾新增更新日志。',
  ] },
  { date: '2026-10-28', items: [
    '极射投影：新增俯视读图、加法规则与投影法求 FCC 初始滑移系。',
  ] },
  { date: '2026-10-26', items: [
    '极射投影：新增分步图解，支持测夹角与晶带。',
    '位错交割：固定交割前后标签位置，拖动进度时不再跳动。',
  ] },
  { date: '2026-10-24', items: [
    '全站：外观改版为实验记录本风格。',
  ] },
  { date: '2026-10-22', items: [
    '网站建立：上线晶面与晶向、极射投影、铁碳相图、典型结构、点阵与间隙、位错交割、三元相图七个模块及启动页。',
  ] },
];

const CSS = `
.changelog {
  position: absolute;
  inset: 0;
  overflow: auto;
  padding: clamp(24px, 4.5vh, 44px) clamp(20px, 5vw, 56px) 56px;
  background: var(--stage-cool);
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}
.changelog-inner { max-width: 820px; margin: 0 auto; }
.cl-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line-strong);
}
.cl-mark {
  width: 40px;
  height: 40px;
  stroke-width: 1.05;
  color: var(--ink);
  --mark-acc: var(--heat);
}
.cl-head h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--ink);
}
.cl-entry {
  display: grid;
  grid-template-columns: 108px minmax(0, 1fr);
  gap: 8px 28px;
  align-items: start;
  padding: 20px 0;
  border-bottom: 1px solid var(--line);
}
.cl-entry:last-child { border-bottom: 0; }
.cl-date {
  margin: 0;
  padding-top: 3px;
  font: 600 13px/1.6 var(--tech);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  color: var(--muted);
}
.cl-entry:first-child .cl-date { color: var(--ink); }
.cl-items {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 12px;
}
.cl-items li {
  font-size: 14px;
  line-height: 1.72;
  color: var(--ink);
}
.cl-tag {
  display: inline-block;
  margin-right: 8px;
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: var(--shell-radius);
  background: var(--panel-soft);
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
  vertical-align: 1px;
}
html[data-theme="dark"] .cl-tag { background: var(--panel); }
@media (max-width: 820px) {
  .changelog { position: static; overflow: visible; padding: 20px 14px 32px; }
  .cl-entry { grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 16px 0; }
  .cl-date { padding-top: 0; }
}
@media (max-width: 480px) {
  .cl-mark { width: 34px; height: 34px; }
}
`;

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function splitItem(text) {
  const i = text.indexOf('：');
  if (i <= 0) return { scope: '', body: text };
  return { scope: text.slice(0, i), body: text.slice(i + 1) };
}

function renderItem(text) {
  const { scope, body } = splitItem(text);
  const tag = scope ? `<span class="cl-tag">${esc(scope)}</span>` : '';
  return `<li>${tag}<span class="cl-body">${esc(body)}</span></li>`;
}

export async function mount(stage, side) {
  side.replaceChildren();
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const box = document.createElement('div');
  box.className = 'changelog';
  box.innerHTML = `
    <div class="changelog-inner">
      <header class="cl-head">
        ${markSvg('changelog', 'glyph cl-mark', 'lg')}
        <h1>更新日志</h1>
      </header>
      <div class="cl-list">
        ${CHANGELOG.map((e) => `<section class="cl-entry"><h2 class="cl-date">${esc(e.date)}</h2><ul class="cl-items">${e.items.map(renderItem).join('')}</ul></section>`).join('')}
      </div>
    </div>
  `;
  stage.appendChild(box);
  return { destroy() { style.remove(); } };
}
