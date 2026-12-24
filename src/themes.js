// The four looks. `css` feeds the HTML interface, the rest the board drawing.
// Palettes are ordered by how distinct the colours are: early levels use the first three.

const THEMES = {
  christmas: {
    id: 'christmas',
    dark: true,
    progress: 'tree',
    ambient: 'snow',
    css: {
      '--bg': 'linear-gradient(180deg, #0D203D 0%, #15315A 55%, #1C4467 100%)',
      '--bg-end': '#1C4467',
      '--text': '#FFFFFF',
      '--text-soft': '#C6D6EE',
      '--glass': 'rgba(255,255,255,0.13)',
      '--glass-border': 'rgba(255,255,255,0.24)',
      '--glass-shadow': '0 8px 24px rgba(0,0,0,0.28)',
      '--panel': 'rgba(17,40,74,0.96)', // cards on top of the board: text over tiles needs a solid ground
      '--status': 'none',
      '--accent': '#E63946',
      '--accent-2': '#F4C430',
      '--accent-text': '#FFFFFF',
      '--btn': 'linear-gradient(135deg, #CF2438, #D9501F)', // white text needs at least 4:1 on it
      '--badge': '#CF2438',
      '--card': 'rgb(255,253,248)',
      '--card-text': '#1E2B44',
      '--card-soft': '#5B6880',
      '--track': 'rgba(255,255,255,0.16)',
      '--theme-color': '#0D203D',
    },
    plate: 'rgba(255,255,255,0.07)',
    plateSide: 'rgba(0,10,30,0.35)',
    tileStyle: 'candy',
    socket: 'rgba(214,232,255,0.15)',
    socketEdge: 'rgba(255,255,255,0.20)',
    target: 'rgba(244,196,48,0.30)',
    targetEdge: '#F4C430',
    trayPanel: 'rgba(255,255,255,0.08)',
    slotPlate: 'rgba(255,255,255,0.12)',
    shadow: 'rgba(0,0,0,0.38)',
    floatText: '#FFFFFF',
    comboText: '#F4C430',
    tile: { thick: 0.13, side: 0.3, gloss: 0.35, edge: 0.45 },
    // 7th colour caramel (was white, which looked like a frozen field)
    palette: ['#E63946', '#2DB36F', '#F4C430', '#6FB7FF', '#A57BFF', '#FF7AB6', '#B8733A'],
  },
  meadow: {
    id: 'meadow',
    dark: false,
    progress: 'garden',
    ambient: 'none',
    css: {
      '--bg': 'radial-gradient(120% 60% at 15% 8%, #FFE9D6 0%, rgba(255,233,214,0) 60%), radial-gradient(110% 55% at 95% 95%, #DCEBFF 0%, rgba(220,235,255,0) 60%), linear-gradient(180deg, #FFF7EC 0%, #F8EEF6 55%, #EEF3F8 100%)',
      '--bg-end': '#EEF3F8',
      '--text': '#3B3355',
      '--text-soft': '#655C80',
      '--glass': 'rgba(255,255,255,0.62)',
      '--glass-border': 'rgba(255,255,255,0.9)',
      '--glass-shadow': '0 8px 22px rgba(80,60,120,0.12)',
      '--panel': 'rgba(255,255,255,0.97)',
      '--status': 'linear-gradient(180deg, rgba(59,51,85,0.62) 0%, rgba(59,51,85,0.5) 62%, rgba(59,51,85,0) 100%)', // iPhones write clock and battery in white
      '--accent': '#7B61FF',
      '--accent-2': '#FF7DB0',
      '--accent-text': '#FFFFFF',
      '--btn': 'linear-gradient(135deg, #6A50F0, #B8479F)',
      '--badge': '#6A50F0',
      '--card': 'rgb(255,255,255)',
      '--card-text': '#3B3355',
      '--card-soft': '#655C80',
      '--track': 'rgba(110,90,150,0.18)',
      '--theme-color': '#FFF7EC',
    },
    plate: 'rgba(255,255,255,0.45)',
    plateSide: 'rgba(120,95,170,0.16)',
    tileStyle: 'candy',
    socket: 'rgba(255,255,255,0.88)',
    socketEdge: 'rgba(110,90,150,0.12)',
    target: 'rgba(123,97,255,0.22)',
    targetEdge: '#7B61FF',
    trayPanel: 'rgba(255,255,255,0.5)',
    slotPlate: 'rgba(255,255,255,0.75)',
    shadow: 'rgba(60,40,100,0.18)',
    floatText: '#3B3355',
    comboText: '#7B61FF',
    tile: { thick: 0.13, side: 0.26, gloss: 0.45, edge: 0.4 },
    palette: ['#F2545B', '#3D8BFF', '#FFC23D', '#3CC27A', '#9B6BF2', '#FF7DB8', '#1EBFB3'],
  },
  dusk: {
    id: 'dusk',
    dark: true,
    progress: 'garden',
    ambient: 'fireflies',
    css: {
      '--bg': 'radial-gradient(90% 50% at 80% 10%, rgba(140,90,220,0.35) 0%, rgba(140,90,220,0) 70%), linear-gradient(180deg, #1B1838 0%, #2A2152 55%, #1A2C4A 100%)',
      '--bg-end': '#1A2C4A',
      '--text': '#F3F0FF',
      '--text-soft': '#B9B2D9',
      '--glass': 'rgba(255,255,255,0.10)',
      '--glass-border': 'rgba(255,255,255,0.18)',
      '--glass-shadow': '0 8px 24px rgba(0,0,0,0.3)',
      '--panel': 'rgba(44,37,86,0.96)',
      '--status': 'none',
      '--accent': '#A88BFF',
      '--accent-2': '#FF8AC9',
      '--accent-text': '#1B1838',
      '--btn': 'linear-gradient(135deg, #A88BFF, #FF8AC9)',
      '--badge': '#C2AEFF',
      '--card': 'rgb(40,34,78)',
      '--card-text': '#F3F0FF',
      '--card-soft': '#B9B2D9',
      '--track': 'rgba(255,255,255,0.14)',
      '--theme-color': '#1B1838',
    },
    plate: 'rgba(255,255,255,0.05)',
    plateSide: 'rgba(0,0,0,0.3)',
    tileStyle: 'candy',
    socket: 'rgba(255,255,255,0.11)',
    socketEdge: 'rgba(255,255,255,0.12)',
    target: 'rgba(168,139,255,0.32)',
    targetEdge: '#C2AEFF',
    trayPanel: 'rgba(255,255,255,0.06)',
    slotPlate: 'rgba(255,255,255,0.11)',
    shadow: 'rgba(0,0,0,0.4)',
    floatText: '#FFFFFF',
    comboText: '#FFD24D',
    tile: { thick: 0.13, side: 0.3, gloss: 0.3, edge: 0.45 },
    palette: ['#FF6B6B', '#4DA3FF', '#FFD24D', '#4ADE80', '#B388FF', '#FF8AC9', '#2DD4BF'],
  },
  paper: {
    id: 'paper',
    dark: false,
    progress: 'garden',
    ambient: 'none',
    css: {
      '--bg': 'linear-gradient(180deg, #F5F1E9 0%, #F1ECE2 100%)',
      '--bg-end': '#F1ECE2',
      '--text': '#34312B',
      '--text-soft': '#6C665A',
      '--glass': 'rgba(255,255,255,0.92)',
      '--glass-border': '#E3DDD0',
      '--glass-shadow': '0 2px 8px rgba(60,50,30,0.08)',
      '--panel': '#FFFFFF',
      '--status': 'linear-gradient(180deg, rgba(52,49,43,0.62) 0%, rgba(52,49,43,0.5) 62%, rgba(52,49,43,0) 100%)',
      '--accent': '#D9604C',
      '--accent-2': '#E3B23C',
      '--accent-text': '#FFFFFF',
      '--btn': 'linear-gradient(135deg, #B84836, #BC5C22)',
      '--badge': '#B84836',
      '--card': '#FFFFFF',
      '--card-text': '#34312B',
      '--card-soft': '#6C665A',
      '--track': '#E7E1D6',
      '--theme-color': '#F5F1E9',
    },
    plate: 'rgba(0,0,0,0)',
    tileStyle: 'flat',
    socket: '#E7E1D5',
    socketEdge: 'rgba(60,50,30,0.06)',
    target: 'rgba(217,96,76,0.2)',
    targetEdge: '#D9604C',
    trayPanel: 'rgba(60,50,30,0.04)',
    slotPlate: '#EAE4D9',
    shadow: 'rgba(60,50,30,0.14)',
    floatText: '#34312B',
    comboText: '#D9604C',
    tile: { thick: 0.09, side: 0.2, gloss: 0, edge: 0.3 },
    palette: ['#D9604C', '#4A7BB7', '#E3B23C', '#6FA67A', '#8E6BB0', '#E08AA5', '#3E9E9A'],
  },
};

const THEME_ORDER = ['christmas', 'meadow', 'dusk', 'paper'];

function defaultThemeId(date) {
  const d = date || new Date();
  const m = d.getMonth();
  const day = d.getDate();
  return (m === 11 || (m === 0 && day <= 6)) ? 'christmas' : 'meadow';
}

// Colour helpers
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(a, b, t) {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}

function rgbStr(c, alpha) {
  return alpha === undefined ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

// Pre-computed shades for each palette colour of a theme.
function tileShades(theme) {
  return theme.palette.map((hex) => {
    const base = hexToRgb(hex);
    const black = [20, 16, 40];
    const white = [255, 255, 255];
    return {
      top: rgbStr(base),
      side: rgbStr(mixRgb(base, black, theme.tile.side)),
      edge: rgbStr(mixRgb(base, black, theme.tile.edge), 0.55),
      gloss: rgbStr(mixRgb(base, white, 0.55), theme.tile.gloss),
      label: rgbStr(mixRgb(base, black, 0.78), 0.92), // outline of the white number
      under: rgbStr(mixRgb(base, black, 0.4)),
      light: rgbStr(mixRgb(base, white, 0.35)),
      hex,
    };
  });
}
