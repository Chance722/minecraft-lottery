/*
 * 方块扭蛋机 · 像素方块与贴图生成
 * 所有贴图均用 16 × 16 像素网格实时绘制成 SVG，不依赖外部图片。
 */
(function (global) {
  'use strict';

  const SIZE = 16;
  const FACES = ['front', 'back', 'right', 'left', 'top', 'bottom'];

  const PALETTE = {
    grassTop: ['#5da93d', '#72c34a', '#4e9635', '#66b642', '#7dcd52', '#46872f'],
    dirt: ['#8a5935', '#7a4b2d', '#98663f', '#6c4128', '#a16d44', '#603923'],
    stone: ['#898989', '#7d7d7d', '#959595', '#747474', '#8e8e8e', '#686868'],
    gold: ['#f5c22d', '#ffd944', '#eeb325', '#ffe56e', '#d79a1b', '#f6cb3c'],
    redstone: ['#e23530', '#ff5a4c', '#a71920', '#ff7562'],
    diamond: ['#4fe1d5', '#93f8ed', '#25adb8', '#c9fff9'],
    tntRed: ['#d7372d', '#ec4b3f', '#bd2d27', '#f15d51', '#ae2925', '#da3b31'],
    pumpkin: ['#e17a1d', '#f08f2a', '#cb6518', '#f6a13c', '#eb8523', '#b95a15'],
    obsidian: ['#17131f', '#1e1730', '#251b3a', '#2f2049', '#3c2860', '#55377f'],
    emerald: ['#20b76a', '#2fd27e', '#179a57', '#4ee38a', '#69eb9c', '#0f824b']
  };

  const WEIGHTS = {
    grassTop: [0.34, 0.24, 0.15, 0.11, 0.09, 0.07],
    dirt: [0.37, 0.21, 0.16, 0.11, 0.08, 0.07],
    stone: [0.36, 0.21, 0.16, 0.12, 0.09, 0.06],
    gold: [0.42, 0.23, 0.13, 0.11, 0.07, 0.04],
    tntRed: [0.4, 0.2, 0.14, 0.1, 0.08, 0.08],
    pumpkin: [0.38, 0.22, 0.14, 0.11, 0.09, 0.06],
    obsidian: [0.31, 0.25, 0.18, 0.12, 0.09, 0.05],
    emerald: [0.34, 0.24, 0.15, 0.12, 0.1, 0.05]
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function noise(palette, seed, weights) {
    const rnd = mulberry32(seed);
    const w = weights || [0.38, 0.21, 0.16, 0.11, 0.08, 0.06];
    const grid = [];
    for (let y = 0; y < SIZE; y++) {
      const row = [];
      for (let x = 0; x < SIZE; x++) {
        let r = rnd();
        let index = 0;
        for (let i = 0; i < w.length; i++) {
          if (r < w[i]) {
            index = i;
            break;
          }
          r -= w[i];
          index = i + 1;
        }
        row.push(palette[Math.min(index, palette.length - 1)]);
      }
      grid.push(row);
    }
    return grid;
  }

  function cloneGrid(grid) {
    return grid.map(function (row) {
      return row.slice();
    });
  }

  function paint(grid, x, y, color) {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    grid[y][x] = color;
  }

  function stamp(grid, ox, oy, shape, colors) {
    shape.forEach(function (cell) {
      const color = typeof cell[2] === 'number' ? colors[cell[2]] : cell[2];
      paint(grid, ox + cell[0], oy + cell[1], color);
    });
  }

  function addOreClusters(grid, clusters, shapes, colors) {
    clusters.forEach(function (cluster, index) {
      const shape = shapes[(cluster[2] || index) % shapes.length];
      const ox = cluster[0];
      const oy = cluster[1];
      shape.forEach(function (cell) {
        const color = colors[cell[2] || 0];
        paint(grid, ox + cell[0], oy + cell[1], color);
      });
    });
  }

  function svgUrl(grid) {
    const parts = [];
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[y].length; x++) {
        parts.push(
          '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + grid[y][x] + '"/>'
        );
      }
    }
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
      parts.join('') +
      '</svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  /* ------------------------------------------------------------
   * 16 × 16 像素贴图
   * ---------------------------------------------------------- */

  const grassTop = noise(PALETTE.grassTop, 11, WEIGHTS.grassTop);
  // 几簇稍亮的草叶像素，让顶面更有手绘感
  [
    [2, 3],
    [3, 3],
    [10, 2],
    [11, 2],
    [6, 7],
    [7, 7],
    [12, 10],
    [13, 10],
    [3, 12],
    [4, 12],
    [8, 14]
  ].forEach(function (p) {
    paint(grassTop, p[0], p[1], '#8bd85c');
  });

  const dirt = noise(PALETTE.dirt, 21, WEIGHTS.dirt);

  const grassSide = cloneGrid(dirt);
  (function () {
    const rnd = mulberry32(41);
    const greens = ['#5da93d', '#72c34a', '#4e9635', '#66b742', '#7dcd52', '#4d9234'];
    for (let x = 0; x < SIZE; x++) {
      const fringe = 2 + ((x * 5 + 2) % 4); // 2 ~ 5 像素的参差草边
      for (let y = 0; y < fringe; y++) {
        let idx = Math.floor(rnd() * greens.length);
        if (y === 0) idx = rnd() > 0.45 ? 1 : 3;
        if (y === fringe - 1) idx = rnd() > 0.5 ? 2 : 5;
        grassSide[y][x] = greens[idx];
      }
      if (fringe < SIZE) grassSide[fringe][x] = '#5f3a23';
    }
  })();

  const stone = noise(PALETTE.stone, 17, WEIGHTS.stone);

  const oreShapes = [
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 2],
      [-1, 1, 2],
      [2, 0, 3]
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [2, 0, 2],
      [0, 1, 2],
      [1, 1, 1],
      [1, -1, 3]
    ],
    [
      [0, 0, 0],
      [-1, 0, 1],
      [1, 0, 2],
      [0, 1, 1],
      [0, -1, 2],
      [-1, 1, 3]
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [1, -1, 0],
      [2, 0, 2],
      [0, 1, 2],
      [-1, 1, 3]
    ]
  ];

  const diamondOre = cloneGrid(stone);
  addOreClusters(
    diamondOre,
    [
      [2, 2, 0],
      [10, 1, 1],
      [13, 8, 2],
      [3, 10, 3],
      [8, 11, 0],
      [7, 5, 2]
    ],
    oreShapes,
    PALETTE.diamond
  );

  const redstoneOre = cloneGrid(stone);
  addOreClusters(
    redstoneOre,
    [
      [2, 3, 1],
      [9, 2, 2],
      [13, 7, 0],
      [4, 10, 3],
      [9, 12, 1],
      [7, 7, 0]
    ],
    oreShapes,
    PALETTE.redstone
  );

  function makeGoldGrid(seed) {
    const grid = noise(PALETTE.gold, seed, WEIGHTS.gold);
    for (let i = 0; i < SIZE; i++) {
      // 左上高光，右下暗部，形成金属块的内嵌边框
      if (i < 15) paint(grid, i, 0, '#fff0a0');
      if (i < 14) paint(grid, i, 1, '#ffe36a');
      if (i < 14) paint(grid, 0, i, '#ffe36a');
      if (i > 0) paint(grid, i, 15, '#a96a12');
      if (i > 1) paint(grid, i, 14, '#c58716');
      if (i > 1) paint(grid, 15, i, '#c58716');
      if (i > 0) paint(grid, 14, i, '#b47714');
      paint(grid, 0, 15, '#f1b624');
      paint(grid, 15, 0, '#f1b624');
    }
    // 中心斜向的亮面反光
    [
      [3, 4],
      [4, 4],
      [4, 5],
      [11, 10],
      [11, 11],
      [12, 11],
      [9, 4],
      [10, 4]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], '#fff3aa');
    });
    return grid;
  }

  const goldFront = makeGoldGrid(30);
  const goldTop = makeGoldGrid(31);

  function makeEmeraldGrid(seed) {
    const grid = noise(PALETTE.emerald, seed, WEIGHTS.emerald);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if ((x + y) % 7 === 0 && x > 1 && y > 1 && x < 14 && y < 14) {
          paint(grid, x, y, '#7bf0aa');
        } else if ((x - y + 32) % 9 === 3 && x > 1 && y > 1 && x < 14 && y < 14) {
          paint(grid, x, y, '#159256');
        }
        // 宝石切面的小块亮暗
        if (x >= 3 && x <= 5 && y >= 3 && y <= 4) paint(grid, x, y, x === 3 && y === 3 ? '#8bf5b5' : '#55e692');
        if (x >= 10 && x <= 12 && y >= 10 && y <= 11) paint(grid, x, y, x === 12 && y === 11 ? '#0f7d49' : '#26bd73');
      }
    }
    for (let i = 0; i < SIZE; i++) {
      if (i < 15) paint(grid, i, 0, '#78efaa');
      if (i < 14) paint(grid, 0, i, '#62e697');
      if (i > 0) paint(grid, i, 15, '#0d7442');
      if (i > 1) paint(grid, 15, i, '#11824a');
    }
    return grid;
  }

  const emeraldFront = makeEmeraldGrid(61);
  const emeraldTop = makeEmeraldGrid(62);

  function makeObsidianGrid(seed) {
    const grid = noise(PALETTE.obsidian, seed, WEIGHTS.obsidian);
    const crystals = [
      [3, 3, 0],
      [10, 2, 1],
      [6, 8, 2],
      [12, 11, 3],
      [2, 12, 1]
    ];
    crystals.forEach(function (c, index) {
      const x = c[0];
      const y = c[1];
      if (index % 2 === 0) {
        paint(grid, x, y, '#8d60d4');
        paint(grid, x + 1, y, '#6542a2');
        paint(grid, x, y + 1, '#5a3a90');
      } else {
        paint(grid, x, y, '#a275e6');
        paint(grid, x, y + 1, '#6542a2');
        paint(grid, x - 1, y + 1, '#4d3286');
      }
    });
    return grid;
  }

  const obsidianSide = makeObsidianGrid(71);
  const obsidianTop = makeObsidianGrid(72);

  function makeTntFront(seed) {
    const grid = noise(PALETTE.tntRed, seed, WEIGHTS.tntRed);
    // 上下的深色捆带
    for (let x = 1; x < 15; x++) {
      grid[3][x] = '#2a1a1b';
      grid[12][x] = '#2a1a1b';
    }
    grid[3][0] = '#b52925';
    grid[3][15] = '#b52925';
    grid[12][0] = '#b52925';
    grid[12][15] = '#b52925';
    // 白色标签带
    for (let y = 4; y <= 11; y++) {
      for (let x = 0; x < SIZE; x++) {
        grid[y][x] = (x + y) % 5 === 0 ? '#efe8dc' : '#f8f1e5';
      }
    }
    // 标签带上下两条浅灰阴影
    for (let x = 0; x < SIZE; x++) {
      grid[4][x] = '#d8d0c4';
      grid[11][x] = '#d1c9bd';
    }
    const ink = '#20181a';
    // T
    [
      [1, 5],
      [2, 5],
      [3, 5],
      [2, 6],
      [2, 7],
      [2, 8],
      [2, 9]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], ink);
    });
    // N
    [
      [5, 5],
      [9, 5],
      [5, 6],
      [6, 6],
      [9, 6],
      [5, 7],
      [7, 7],
      [9, 7],
      [5, 8],
      [8, 8],
      [9, 8],
      [5, 9],
      [9, 9]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], ink);
    });
    // T
    [
      [11, 5],
      [12, 5],
      [13, 5],
      [12, 6],
      [12, 7],
      [12, 8],
      [12, 9]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], ink);
    });
    return grid;
  }

  const tntFront = makeTntFront(51);
  const tntTop = (function () {
    const grid = noise(PALETTE.tntRed, 52, WEIGHTS.tntRed);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (x === 0 || y === 0) grid[y][x] = '#f26a5c';
        if (x === 15 || y === 15) grid[y][x] = '#982521';
      }
    }
    for (let y = 5; y <= 10; y++) {
      for (let x = 5; x <= 10; x++) {
        grid[y][x] = '#321d1d';
      }
    }
    for (let y = 6; y <= 9; y++) {
      for (let x = 6; x <= 9; x++) {
        grid[y][x] = '#211315';
      }
    }
    paint(grid, 7, 7, '#d7b36a');
    paint(grid, 8, 8, '#d7b36a');
    return grid;
  })();

  function makePumpkinBase(seed) {
    const grid = noise(PALETTE.pumpkin, seed, WEIGHTS.pumpkin);
    // 南瓜瓣的竖向深色纹路
    [2, 7, 12].forEach(function (x) {
      for (let y = 1; y < 15; y++) {
        if (y % 4 !== 0) paint(grid, x, y, '#bd5b15');
      }
    });
    for (let x = 0; x < SIZE; x++) {
      paint(grid, x, 0, '#f7a844');
      paint(grid, x, 15, '#a64c10');
    }
    return grid;
  }

  const pumpkinFront = (function () {
    const grid = makePumpkinBase(81);
    // 擦掉脸部区域的竖向纹路，让雕刻图案更干净
    for (let y = 5; y <= 12; y++) {
      for (let x = 2; x <= 13; x++) {
        if (x === 2 || x === 7 || x === 12) {
          grid[y][x] = (x + y) % 2 === 0 ? '#ed8824' : '#e67e1e';
        }
      }
    }
    const dark = '#4a200c';
    const deep = '#361508';
    const glow = '#ffd35c';
    // 三角眼睛
    [
      [4, 5],
      [5, 5],
      [3, 6],
      [4, 7],
      [3, 6],
      [6, 6],
      [3, 7],
      [6, 7],
      [10, 5],
      [11, 5],
      [9, 6],
      [12, 6],
      [9, 7],
      [12, 7]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], dark);
    });
    [
      [4, 6],
      [5, 6],
      [10, 6],
      [11, 6]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], glow);
    });
    [
      [4, 7],
      [5, 7],
      [10, 7],
      [11, 7]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], deep);
    });
    // 鼻子
    paint(grid, 7, 8, dark);
    paint(grid, 8, 8, dark);
    paint(grid, 7, 9, deep);
    paint(grid, 8, 9, dark);
    // 锯齿大嘴
    [
      [2, 10],
      [3, 10],
      [5, 10],
      [6, 10],
      [9, 10],
      [10, 10],
      [12, 10],
      [13, 10]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], dark);
    });
    for (let x = 2; x <= 13; x++) paint(grid, x, 11, deep);
    [
      [2, 12],
      [3, 12],
      [5, 12],
      [6, 12],
      [9, 12],
      [10, 12],
      [12, 12],
      [13, 12]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], dark);
    });
    [
      [4, 12],
      [7, 12],
      [8, 12],
      [11, 12]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], glow);
    });
    return grid;
  })();

  const pumpkinSide = makePumpkinBase(82);
  const pumpkinTop = (function () {
    const grid = noise(PALETTE.pumpkin, 83, WEIGHTS.pumpkin);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
        if (d > 11) grid[y][x] = '#bd5b15';
        if (d < 5) grid[y][x] = '#c45f16';
        if (d < 3.1) grid[y][x] = '#4c2b12';
        if (d < 1.7) grid[y][x] = '#7d561f';
      }
    }
    paint(grid, 7, 7, '#b58a3c');
    paint(grid, 8, 8, '#8e6a2b');
    return grid;
  })();

  /* ------------------------------------------------------------
   * 方块资料
   * ---------------------------------------------------------- */

  const BLOCKS = {
    grass: {
      id: 'grass',
      name: '草方块',
      en: 'GRASS BLOCK',
      accent: '#76ca4b',
      accent2: '#d3a06b',
      tex: {
        front: svgUrl(grassSide),
        back: svgUrl(dirt),
        right: svgUrl(grassSide),
        left: svgUrl(dirt),
        top: svgUrl(grassTop),
        bottom: svgUrl(dirt)
      }
    },
    diamond: {
      id: 'diamond',
      name: '钻石矿石',
      en: 'DIAMOND ORE',
      accent: '#52e4dc',
      accent2: '#b8fff8',
      tex: {
        front: svgUrl(diamondOre),
        back: svgUrl(diamondOre),
        right: svgUrl(diamondOre),
        left: svgUrl(diamondOre),
        top: svgUrl(diamondOre),
        bottom: svgUrl(stone)
      }
    },
    gold: {
      id: 'gold',
      name: '金块',
      en: 'BLOCK OF GOLD',
      accent: '#ffd43b',
      accent2: '#fff1a1',
      tex: {
        front: svgUrl(goldFront),
        back: svgUrl(goldFront),
        right: svgUrl(goldFront),
        left: svgUrl(goldFront),
        top: svgUrl(goldTop),
        bottom: svgUrl(goldFront)
      }
    },
    redstone: {
      id: 'redstone',
      name: '红石矿石',
      en: 'REDSTONE ORE',
      accent: '#ff5b4d',
      accent2: '#ffb0a6',
      tex: {
        front: svgUrl(redstoneOre),
        back: svgUrl(redstoneOre),
        right: svgUrl(redstoneOre),
        left: svgUrl(redstoneOre),
        top: svgUrl(redstoneOre),
        bottom: svgUrl(stone)
      }
    },
    tnt: {
      id: 'tnt',
      name: 'TNT',
      en: 'TNT BLOCK',
      accent: '#f05a4c',
      accent2: '#ffe5d8',
      tex: {
        front: svgUrl(tntFront),
        back: svgUrl(tntFront),
        right: svgUrl(tntFront),
        left: svgUrl(tntFront),
        top: svgUrl(tntTop),
        bottom: svgUrl(tntTop)
      }
    },
    pumpkin: {
      id: 'pumpkin',
      name: '南瓜灯',
      en: 'JACK O\'LANTERN',
      accent: '#ff9a2e',
      accent2: '#ffe071',
      tex: {
        front: svgUrl(pumpkinFront),
        back: svgUrl(pumpkinSide),
        right: svgUrl(pumpkinSide),
        left: svgUrl(pumpkinSide),
        top: svgUrl(pumpkinTop),
        bottom: svgUrl(pumpkinSide)
      }
    },
    obsidian: {
      id: 'obsidian',
      name: '黑曜石',
      en: 'OBSIDIAN',
      accent: '#9a6ae3',
      accent2: '#d1b5ff',
      tex: {
        front: svgUrl(obsidianSide),
        back: svgUrl(obsidianSide),
        right: svgUrl(obsidianSide),
        left: svgUrl(obsidianSide),
        top: svgUrl(obsidianTop),
        bottom: svgUrl(obsidianSide)
      }
    },
    emerald: {
      id: 'emerald',
      name: '绿宝石块',
      en: 'BLOCK OF EMERALD',
      accent: '#37d98a',
      accent2: '#b4ffd5',
      tex: {
        front: svgUrl(emeraldFront),
        back: svgUrl(emeraldTop),
        right: svgUrl(emeraldFront),
        left: svgUrl(emeraldFront),
        top: svgUrl(emeraldTop),
        bottom: svgUrl(emeraldFront)
      }
    }
  };

  const ORDER = ['grass', 'diamond', 'gold', 'tnt', 'redstone', 'pumpkin', 'obsidian', 'emerald'];

  function mountStyles() {
    if (document.getElementById('block-texture-styles')) return;
    const rules = [];
    ORDER.forEach(function (id) {
      const block = BLOCKS[id];
      const vars = FACES.map(function (face) {
        return '--tex-' + face + ':' + block.tex[face] + ';';
      }).join('');
      rules.push(
        '.mc-cube[data-block="' +
          id +
          '"], .ob-scene[data-block="' +
          id +
          '"]{' +
          vars +
          '}'
      );
    });
    const style = document.createElement('style');
    style.id = 'block-texture-styles';
    style.textContent = rules.join('\n');
    document.head.appendChild(style);
  }

  function createCube(blockId, size, extraClass) {
    const el = document.createElement('div');
    el.className = 'mc-cube' + (extraClass ? ' ' + extraClass : '');
    el.dataset.block = blockId;
    el.setAttribute('aria-hidden', 'true');
    if (size) {
      el.style.setProperty('--size', typeof size === 'number' ? size + 'px' : size);
    }
    el.innerHTML = FACES.map(function (face) {
      return '<span class="mc-face mc-face--' + face + '"></span>';
    }).join('');
    return el;
  }

  function setCubeBlock(el, blockId) {
    if (!el || !BLOCKS[blockId]) return;
    el.dataset.block = blockId;
  }

  global.BlockGachaBlocks = {
    BLOCKS: BLOCKS,
    ORDER: ORDER,
    FACES: FACES,
    mountStyles: mountStyles,
    createCube: createCube,
    setCubeBlock: setCubeBlock
  };
})(window);
