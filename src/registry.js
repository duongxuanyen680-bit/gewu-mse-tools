// 模块注册表：每个模块的身份只在这里写一次。
// 导航、启动页目录、侧栏铭牌、页面标题、截图脚本都从这里读。
// 标志的图形（marks.js）、粒子形态（launch-cloud.js）和配色（styles.css）是各模块的美术，按 hash 对应。
//
// hash：地址栏里的名字。name：模块名。persona：标本铭牌上的人名代号，只用 Gewu Serif 子集里的字。
// term：人名代号取自的术语。blurb：一句话说明。load：按需载入模块代码。
export const MODULES = [
  {
    hash: 'crystal', name: '晶面与晶向', persona: '米勒', term: '米勒指数',
    blurb: '输入米勒指数，在立方与六方晶胞中绘出晶面和晶向，并以识图训练自测。',
    load: () => import('./modules/crystal.js'),
  },
  {
    hash: 'stereo', name: '极射投影', persona: '吴氏', term: '吴氏网',
    blurb: '(001) 标准极射投影。在参考球与投影面上观察极点、晶带、夹角和 FCC 滑移系。',
    load: () => import('./modules/stereo.js'),
  },
  {
    hash: 'fe-c', name: '铁碳相图', persona: '奥氏', term: '奥氏体',
    blurb: '选定含碳量，从液相冷至室温，核对各相区杠杆与室温平衡组织。',
    load: () => import('./modules/fec.js'),
  },
  {
    hash: 'structures', name: '典型结构', persona: '鲍林', term: '鲍林规则',
    blurb: '典型共价与离子晶体结构，旋转晶胞观察空间点阵、配位多面体与近邻键合。',
    load: () => import('./modules/structures.js'),
  },
  {
    hash: 'lattice', name: '点阵与间隙', persona: '布拉维', term: '布拉维点阵',
    blurb: 'BCC、FCC 与 HCP 点阵，独立切换阵点、八面体/四面体间隙与密排面方向。',
    load: () => import('./modules/lattice.js'),
  },
  {
    hash: 'dislocation', name: '位错交割', persona: '柏氏', term: '柏氏矢量',
    blurb: '两条位错交割，拖动进度观察台阶属于扭折还是割阶及其滑移阻力。',
    load: () => import('./modules/dislocation.js'),
  },
  {
    hash: 'ternary', name: '三元相图', persona: '吉布斯', term: '吉布斯三角形',
    blurb: '三元共晶与三元匀晶相图，同步对照立体模型、等温截面、垂直截面与液相面投影。',
    load: () => import('./modules/ternary.js'),
  },
  {
    hash: 'ttt', name: '奥氏体转变', persona: '贝氏', term: '贝氏体',
    blurb: '共析钢等温转变（TTT）与连续冷却转变（CCT）图，观察保温与冷速对室温组织的影响。',
    load: () => import('./modules/ttt.js'),
  },
];

// 更新日志不算教学模块：导航末尾多一项，启动页目录不收，没有铭牌。
export const NAV = [...MODULES, { hash: 'changelog', name: '更新日志', load: () => import('./modules/changelog.js') }];

export function navEntry(hash) {
  return NAV.find((mod) => mod.hash === hash);
}
