// 铁碳相区填色。亮色铺在 --plot 上；暗色沿用亮色的色相，压到能铺在暗色 --plot 上。
// γ 与 δ+γ 本就是同一块颜色。
export const FEC_FILL = {
  L: '#dceef6',
  'L+δ': '#cfe69f',
  'δ': '#e0ec86',
  'δ+γ': '#a3dab5',
  'γ': '#a3dab5',
  'L+γ': '#f2d68a',
  'L+Fe3C': '#f2ad8c',
  'γ+Fe3C': '#e8c3a2',
  'γ+α': '#86cfc3',
  'α': '#c2e6a4',
  'α+Fe3C': '#e3c08f',
};

export const FEC_BAND = {
  hypo: '#cdeadb',
  hyper: '#e6dcc4',
  hypoE: '#eec99a',
  hyperE: '#f0b49a',
  wedge: '#e2d3bd',
};

const FEC_FILL_DARK = {
  L: '#2a6482',
  'L+δ': '#395e26',
  'δ': '#4d6128',
  'δ+γ': '#27704a',
  'γ': '#27704a',
  'L+γ': '#9a7430',
  'L+Fe3C': '#a34a2a',
  'γ+Fe3C': '#7c4a38',
  'γ+α': '#1f7466',
  'α': '#3a7230',
  'α+Fe3C': '#8a4d38',
};

const FEC_BAND_DARK = {
  hypo: '#2e6840',
  hyper: '#6e6450',
  hypoE: '#8a4d38',
  hyperE: '#b06850',
  wedge: '#5a4634',
};

export function fecFill(name, theme) {
  if (theme === 'dark' && FEC_FILL_DARK[name]) return FEC_FILL_DARK[name];
  return FEC_FILL[name];
}

export function fecBand(key, theme) {
  if (theme === 'dark' && FEC_BAND_DARK[key]) return FEC_BAND_DARK[key];
  return FEC_BAND[key];
}
