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
   * 扩充方块库：矿石、木石、建筑与功能方块（共 40 款）
   * ---------------------------------------------------------- */

  function blankGrid(color) {
    const grid = [];
    for (let y = 0; y < SIZE; y++) {
      const row = [];
      for (let x = 0; x < SIZE; x++) row.push(color);
      grid.push(row);
    }
    return grid;
  }

  function makePlankGrid(seed, shades) {
    const colors = shades || ['#b9854e', '#c89257', '#aa7441', '#d5a064', '#a06b3b', '#be8953'];
    const grid = noise(colors, seed, [0.3, 0.23, 0.18, 0.13, 0.1, 0.06]);
    const joints = [5, 11, 3, 9];
    const seam = '#6b4528';
    for (let row = 0; row < 4; row++) {
      const y0 = row * 4;
      for (let x = 0; x < SIZE; x++) {
        if ((x + row * 3) % 5 !== 0) paint(grid, x, y0, '#dfad70');
        paint(grid, x, y0 + 3, seam);
      }
      for (let y = y0; y < y0 + 4; y++) {
        paint(grid, joints[row], y, seam);
        if (y === y0 + 1) paint(grid, joints[row] + 1, y, '#8d6038');
      }
      paint(grid, (joints[row] + 8) % 16, y0 + 1, '#89603a');
    }
    return grid;
  }

  function makeCobbleGrid(mossy, seed) {
    const grid = blankGrid('#454a53');
    const stones = [
      [0, 0, 5, 3],
      [6, 0, 4, 3],
      [11, 0, 5, 3],
      [0, 4, 3, 4],
      [4, 4, 6, 4],
      [11, 4, 5, 4],
      [0, 9, 4, 3],
      [5, 9, 5, 3],
      [11, 9, 5, 3],
      [0, 13, 7, 3],
      [8, 13, 4, 3],
      [13, 13, 3, 3]
    ];
    const tones = ['#777c86', '#858b96', '#696f79', '#8e949f', '#717782', '#9298a2'];
    stones.forEach(function (rect, index) {
      const x0 = rect[0];
      const y0 = rect[1];
      const w = rect[2];
      const h = rect[3];
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          let color = tones[(index * 3 + x * 5 + y * 7 + seed) % tones.length];
          if (y === y0 || x === x0) color = '#a4aab3';
          if (y === y0 + h - 1 || x === x0 + w - 1) color = '#555a64';
          paint(grid, x, y, color);
        }
      }
      paint(grid, x0 + 1, y0, '#b7bcc4');
    });
    if (mossy) {
      const rnd = mulberry32(seed + 211);
      const moss = ['#5b9237', '#73b147', '#4a7b30', '#86c558', '#3f6d2b'];
      const patches = [
        [0, 0],
        [1, 1],
        [5, 2],
        [14, 0],
        [2, 6],
        [7, 7],
        [15, 7],
        [3, 11],
        [10, 12],
        [6, 14],
        [14, 15]
      ];
      patches.forEach(function (point) {
        for (let i = 0; i < 4; i++) {
          paint(grid, point[0] + Math.floor(rnd() * 2), point[1] + Math.floor(rnd() * 2), moss[Math.floor(rnd() * moss.length)]);
        }
      });
    }
    return grid;
  }

  function makeLogSideGrid(seed, colors, dark, highlight, knots) {
    const grid = noise(colors, seed, [0.39, 0.27, 0.19, 0.15]);
    for (let x = 0; x < SIZE; x++) {
      if (x % 4 === 0) {
        for (let y = 0; y < SIZE; y++) {
          if ((x + y * 3) % 5 !== 0) paint(grid, x, y, dark);
        }
      }
      if (x % 4 === 2) {
        for (let y = 0; y < SIZE; y++) {
          if ((x * 3 + y) % 7 === 0) paint(grid, x, y, highlight);
        }
      }
    }
    (knots || []).forEach(function (point) {
      paint(grid, point[0], point[1], dark);
      paint(grid, point[0] + 1, point[1], highlight);
      paint(grid, point[0], point[1] + 1, '#3b291a');
      paint(grid, point[0] + 1, point[1] + 1, dark);
    });
    return grid;
  }

  function makeLogTopGrid(seed, ringColors, barkColor) {
    const grid = noise(ringColors, seed, [0.34, 0.26, 0.2, 0.12, 0.08]);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const d = Math.max(Math.abs(x - 7), Math.abs(y - 7));
        if (d >= 7) paint(grid, x, y, (x + y + seed) % 4 === 0 ? '#9c7350' : barkColor);
        else if (d === 6) paint(grid, x, y, ringColors[3]);
        else if (d === 5) paint(grid, x, y, ringColors[2]);
        else if (d === 4) paint(grid, x, y, ringColors[1]);
        else if (d === 3) paint(grid, x, y, ringColors[3]);
        else if (d === 2) paint(grid, x, y, ringColors[0]);
        else paint(grid, x, y, ringColors[2]);
      }
    }
    paint(grid, 7, 7, ringColors[3]);
    paint(grid, 8, 8, ringColors[3]);
    paint(grid, 7, 8, ringColors[0]);
    paint(grid, 8, 7, ringColors[0]);
    return grid;
  }

  function makeBirchSide(seed) {
    const grid = noise(['#e8e4d8', '#dedacd', '#f3f0e6', '#d3cec0'], seed, [0.37, 0.27, 0.2, 0.16]);
    const marks = [
      [1, 1, 3],
      [9, 2, 4],
      [4, 5, 2],
      [12, 7, 3],
      [0, 9, 4],
      [8, 10, 2],
      [2, 13, 3],
      [11, 14, 4]
    ];
    marks.forEach(function (mark) {
      for (let x = 0; x < mark[2]; x++) {
        paint(grid, mark[0] + x, mark[1], x % 2 === 0 ? '#494740' : '#6a675f');
        if (x % 2 === 0) paint(grid, mark[0] + x, mark[1] + 1, '#9e9a8f');
      }
    });
    return grid;
  }

  function makeBrickGrid(seed) {
    const grid = blankGrid('#cec2b0');
    const reds = ['#a64c3c', '#b95a46', '#954333', '#c1654e', '#9d4738'];
    for (let y = 0; y < SIZE; y++) {
      const row = Math.floor(y / 4);
      const offset = row % 2 === 0 ? 0 : 4;
      for (let x = 0; x < SIZE; x++) {
        if (y % 4 === 3 || (x + offset) % 8 === 7) continue;
        let color = reds[(row * 2 + Math.floor((x + offset) / 8) * 3 + seed) % reds.length];
        if (y % 4 === 0) color = '#cf7760';
        if (y % 4 === 2) color = '#85382f';
        paint(grid, x, y, color);
      }
    }
    return grid;
  }

  function makeMetalGrid(seed, colors, light, light2, shadow, shadow2) {
    const grid = noise(colors, seed, [0.36, 0.23, 0.16, 0.11, 0.08, 0.06]);
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, light);
      if (i < 15) paint(grid, i, 1, light2);
      if (i < 15) paint(grid, 0, i, light2);
      paint(grid, i, 15, shadow);
      if (i > 0) paint(grid, i, 14, shadow2);
      if (i > 0) paint(grid, 15, i, shadow2);
      if (i > 1) paint(grid, 14, i, shadow);
    }
    [
      [3, 4],
      [4, 4],
      [4, 5],
      [10, 3],
      [11, 3],
      [11, 10],
      [12, 10],
      [12, 11]
    ].forEach(function (point) {
      paint(grid, point[0], point[1], light);
    });
    return grid;
  }

  function makeOre(base, clusters, shapes, colors) {
    const grid = cloneGrid(base);
    addOreClusters(grid, clusters, shapes, colors);
    return grid;
  }

  const stoneClean = (function () {
    const grid = noise(['#858991', '#797d85', '#8e9299', '#6f737b', '#92969d', '#666a72'], 17, WEIGHTS.stone);
    [
      [3, 4],
      [4, 4],
      [4, 5],
      [10, 9],
      [11, 9],
      [11, 10],
      [12, 10]
    ].forEach(function (point) {
      paint(grid, point[0], point[1], '#696d75');
    });
    return grid;
  })();

  const dirtClean = (function () {
    const grid = cloneGrid(dirt);
    [
      [3, 2, '#ad7850'],
      [10, 5, '#b27d52'],
      [5, 11, '#b68155'],
      [13, 13, '#633b25'],
      [14, 3, '#603923']
    ].forEach(function (point) {
      paint(grid, point[0], point[1], point[2]);
      if (point[1] < 15) paint(grid, point[0], point[1] + 1, '#6c4128');
    });
    return grid;
  })();

  const cobble = makeCobbleGrid(false, 91);
  const mossyCobble = makeCobbleGrid(true, 93);
  const oakPlanks = makePlankGrid(101);
  const oakLogSide = makeLogSideGrid(111, ['#8d6139', '#7a522f', '#a07345', '#684427'], '#51351f', '#bd8d59', [[4, 4], [11, 11]]);
  const oakLogTop = makeLogTopGrid(112, ['#c89760', '#af7e4c', '#d6a972', '#8e6138', '#e2b983'], '#69472b');
  const birchLogSide = makeBirchSide(121);
  const birchLogTop = makeLogTopGrid(122, ['#d8cfb5', '#c8bd9f', '#e8e0ca', '#a89d82', '#f2ebd8'], '#e4dfd2');
  const craftSide = (function () {
    const grid = makePlankGrid(131);
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, '#5a3a20');
      paint(grid, 0, i, '#5a3a20');
      paint(grid, 15, i, '#5a3a20');
      paint(grid, i, 15, '#5a3a20');
    }
    const saw = [
      [3, 4], [4, 4], [5, 4], [6, 4], [6, 5], [6, 6], [5, 7], [4, 7], [3, 7], [3, 6]
    ];
    saw.forEach(function (p) {
      paint(grid, p[0], p[1], '#d5d0c3');
      paint(grid, p[0], p[1] + 1, '#776c60');
    });
    const hammer = [
      [9, 5], [10, 5], [11, 5], [12, 5], [10, 6], [10, 7], [10, 8], [10, 9], [10, 10]
    ];
    hammer.forEach(function (p, index) {
      paint(grid, p[0], p[1], index < 4 ? '#64666e' : '#8c603c');
    });
    return grid;
  })();
  const craftTop = (function () {
    const grid = makePlankGrid(132);
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, '#57371f');
      paint(grid, 0, i, '#57371f');
      paint(grid, 15, i, '#57371f');
      paint(grid, i, 15, '#57371f');
    }
    for (let y = 2; y <= 13; y++) {
      for (let x = 2; x <= 13; x++) {
        const cell = (x <= 5 ? 0 : x <= 9 ? 1 : 2) + (y <= 5 ? 0 : y <= 9 ? 3 : 6);
        const fills = ['#8f633d', '#6f4b2f', '#9d7047', '#6a472d', '#c08c56', '#78502f', '#8f633d', '#6d472a', '#a6744a'];
        paint(grid, x, y, fills[cell]);
        if (x === 5 || x === 9 || x === 10 || y === 5 || y === 9 || y === 10) paint(grid, x, y, '#3f2919');
      }
    }
    return grid;
  })();
  const furnaceSide = makeCobbleGrid(false, 141);
  const furnaceFront = (function () {
    const grid = makeCobbleGrid(false, 142);
    for (let x = 0; x < SIZE; x++) {
      paint(grid, x, 0, '#a1a6ae');
      paint(grid, x, 1, '#6f747d');
    }
    for (let y = 5; y <= 12; y++) {
      for (let x = 3; x <= 12; x++) {
        paint(grid, x, y, y === 5 || x === 3 || x === 12 ? '#252a31' : '#11151b');
      }
    }
    [
      [5, 10], [6, 10], [7, 10], [8, 10], [9, 10], [10, 10],
      [6, 9], [7, 9], [8, 9], [9, 9], [7, 8], [8, 8], [7, 7], [8, 7]
    ].forEach(function (p, index) {
      paint(grid, p[0], p[1], index % 3 === 0 ? '#ffd15a' : index % 3 === 1 ? '#ff972f' : '#e15f25');
    });
    for (let x = 5; x <= 10; x++) paint(grid, x, 3, '#343840');
    return grid;
  })();
  const bookshelf = (function () {
    const grid = makePlankGrid(151);
    const spines = ['#b94b3c', '#4b78ad', '#d6a83d', '#548a50', '#8a56a6', '#c7743f', '#3d8d91', '#b35f84'];
    function shelfRow(yStart) {
      let bookIndex = 0;
      for (let x = 0; x < SIZE; x++) {
        if (x % 3 === 2) continue;
        const top = yStart + ((x * 3 + bookIndex) % 3 === 0 ? 1 : 0);
        for (let y = top; y < yStart + 5; y++) {
          let color = spines[(bookIndex + yStart) % spines.length];
          if (y === top) color = '#f4dfae';
          if (y === top + 2) color = '#edcc70';
          paint(grid, x, y, color);
        }
        if (x % 3 === 1) bookIndex++;
      }
    }
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, '#5a3a20');
      paint(grid, i, 1, '#ad7b47');
      paint(grid, i, 7, '#694428');
      paint(grid, i, 8, '#bd8a54');
      paint(grid, i, 14, '#694428');
      paint(grid, i, 15, '#4d311c');
    }
    shelfRow(2);
    shelfRow(9);
    return grid;
  })();
  const bricks = makeBrickGrid(161);
  const glass = (function () {
    const grid = blankGrid('#79bfdc');
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const edge = x === 0 || y === 0 || x === 15 || y === 15;
        const d = x - y;
        let color = (x * 3 + y * 5) % 13 < 2 ? '#9bd8ea' : '#7fc8e0';
        if (d === -4 || d === -3 || d === -2) color = '#f3fdff';
        if (d === 2 || d === 3) color = '#baefff';
        if (edge) color = (x + y) % 5 === 0 ? '#eefcff' : '#c7f2ff';
        paint(grid, x, y, color);
      }
    }
    return grid;
  })();
  const ice = (function () {
    const grid = noise(['#8cd9f0', '#a7e9f9', '#74c2df', '#c2f3fc', '#64b1d0', '#97dff4'], 171, [0.35, 0.24, 0.17, 0.1, 0.08, 0.06]);
    const cracks = [
      [2, 2], [3, 3], [4, 3], [5, 4], [8, 3], [9, 4], [10, 4], [11, 5],
      [4, 9], [5, 10], [5, 11], [6, 12], [12, 10], [13, 11], [13, 12], [2, 13], [3, 12]
    ];
    cracks.forEach(function (p) {
      paint(grid, p[0], p[1], '#e9fbff');
    });
    [
      [0, 0], [1, 0], [0, 1], [15, 15], [14, 15], [15, 14], [12, 2], [13, 2], [13, 3]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], '#d9f8ff');
    });
    return grid;
  })();
  const sand = noise(['#dfcf8c', '#e8d99a', '#d4c17b', '#f0e2aa', '#cbb875', '#f4e8b9'], 181, [0.36, 0.23, 0.17, 0.1, 0.08, 0.06]);
  const sandstone = (function () {
    const grid = noise(['#d9c48d', '#e3cf9c', '#cdb47b', '#ebd9aa', '#c7ad72'], 191, [0.34, 0.25, 0.18, 0.13, 0.1]);
    for (let x = 0; x < SIZE; x++) {
      paint(grid, x, 0, '#f1e2b8');
      paint(grid, x, 1, '#e9d6a8');
      paint(grid, x, 2, '#d5bd86');
      paint(grid, x, 3, '#b79a63');
      paint(grid, x, 4, '#e5d09c');
      paint(grid, x, 13, '#c7ac72');
      paint(grid, x, 15, '#ac8d58');
    }
    for (let y = 6; y <= 11; y++) {
      paint(grid, 3, y, '#b79c68');
      paint(grid, 4, y, '#ead7a7');
      paint(grid, 11, y, '#b79c68');
      paint(grid, 12, y, '#ead7a7');
      if (y === 6 || y === 11) {
        for (let x = 4; x <= 11; x++) paint(grid, x, y, '#c4a971');
      }
    }
    return grid;
  })();
  const gravel = (function () {
    const grid = noise(['#82848a', '#6d7077', '#9a999b', '#77706b', '#b0aeb0', '#5f626a'], 201, [0.28, 0.22, 0.18, 0.14, 0.1, 0.08]);
    [
      [2, 2, '#a9a8a9'], [3, 2, '#777a82'], [8, 4, '#998b7f'], [9, 4, '#6e7178'],
      [12, 8, '#b7b5b4'], [4, 10, '#726b65'], [5, 10, '#999798'], [10, 13, '#a39b92']
    ].forEach(function (p) {
      paint(grid, p[0], p[1], p[2]);
    });
    return grid;
  })();
  const bedrock = (function () {
    const grid = noise(['#4e5058', '#3b3d44', '#62656d', '#2e3036', '#757880', '#24262b'], 211, [0.3, 0.25, 0.17, 0.13, 0.09, 0.06]);
    [
      [1, 1, 4, 2], [8, 0, 5, 3], [2, 8, 3, 3], [11, 8, 3, 4], [5, 12, 5, 2], [13, 4, 2, 2]
    ].forEach(function (chunk, index) {
      for (let y = chunk[1]; y < chunk[1] + chunk[3]; y++) {
        for (let x = chunk[0]; x < chunk[0] + chunk[2]; x++) {
          paint(grid, x, y, (x + y + index) % 3 === 0 ? '#44464e' : '#303239');
        }
      }
    });
    return grid;
  })();
  const ironBlock = makeMetalGrid(
    221,
    ['#c8cdd3', '#d8dce1', '#bcc2c9', '#afb6bf', '#e3e7eb', '#9ea6b0'],
    '#f8fafc',
    '#e9edf1',
    '#7a8490',
    '#929ba6'
  );
  const lapisBlock = (function () {
    const grid = noise(['#2554ad', '#2f67c7', '#1c428f', '#3b75d9', '#214b9f', '#173678'], 231, [0.34, 0.24, 0.16, 0.11, 0.09, 0.06]);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (x === 0 || y === 0 || x === 15 || y === 15) paint(grid, x, y, x > 13 || y > 13 ? '#15306e' : '#5788e7');
        if (x === 1 && y > 0 && y < 15) paint(grid, x, y, '#4779d9');
        if (y === 1 && x > 0 && x < 15) paint(grid, x, y, '#4779d9');
      }
    }
    [
      [4, 4, '#78a6f5'], [5, 4, '#d5b552'], [10, 6, '#78a6f5'], [11, 6, '#d5b552'],
      [6, 10, '#d5b552'], [7, 11, '#78a6f5'], [11, 12, '#d5b552'], [3, 12, '#78a6f5']
    ].forEach(function (p) {
      paint(grid, p[0], p[1], p[2]);
    });
    return grid;
  })();
  const amethyst = (function () {
    const grid = noise(['#7b4bb4', '#8f61cc', '#683c9b', '#a57ce0', '#5d328b', '#bd99f0'], 241, [0.29, 0.23, 0.18, 0.13, 0.1, 0.07]);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const edge = x === 0 || y === 0 || x === 15 || y === 15;
        if (edge) paint(grid, x, y, x > 12 || y > 12 ? '#4c286f' : '#c5a5f3');
        if (x <= 5 && y <= 5) paint(grid, x, y, (x + y) % 4 === 0 ? '#c7a5f4' : '#996bd3');
        if (x >= 10 && y >= 10) paint(grid, x, y, (x + y) % 4 === 0 ? '#533078' : '#6c429f');
        if ((x === 7 || x === 8) && y > 1 && y < 14) paint(grid, x, y, '#6a3d9b');
        if ((y === 7 || y === 8) && x > 1 && x < 14) paint(grid, x, y, '#8a5bc5');
      }
    }
    [
      [3, 3], [4, 3], [3, 4], [11, 4], [12, 4], [12, 5], [4, 11], [5, 12], [11, 11], [12, 11], [12, 12]
    ].forEach(function (p) {
      paint(grid, p[0], p[1], '#e6d4ff');
    });
    return grid;
  })();
  const coalOre = makeOre(
    stone,
    [[2, 2, 0], [9, 1, 2], [13, 6, 1], [4, 8, 3], [9, 11, 0], [6, 5, 1]],
    oreShapes,
    ['#1b1d22', '#2c2f36', '#0e1014', '#454851']
  );
  const ironOre = makeOre(
    stone,
    [[2, 3, 2], [10, 2, 0], [13, 8, 3], [4, 11, 1], [8, 7, 2], [9, 13, 0]],
    oreShapes,
    ['#d5ad91', '#edd0b9', '#b98c72', '#f6e2d0']
  );
  const goldOre = makeOre(
    stone,
    [[3, 2, 1], [10, 2, 2], [12, 8, 0], [3, 9, 3], [8, 11, 1], [7, 6, 3]],
    oreShapes,
    PALETTE.gold
  );
  const emeraldOre = makeOre(
    stone,
    [[2, 3, 3], [9, 2, 1], [13, 8, 0], [4, 10, 2], [9, 12, 3], [7, 6, 1]],
    oreShapes,
    ['#37d98a', '#82f6b5', '#16965a', '#c4ffdf']
  );
  const glowstone = (function () {
    const grid = noise(['#ae7d3a', '#ca994d', '#8e622e', '#e3b86a', '#775026'], 251, [0.32, 0.24, 0.18, 0.14, 0.12]);
    const lights = [
      [2, 2], [3, 2], [2, 3], [8, 1], [9, 1], [9, 2], [13, 4], [14, 4], [14, 5],
      [5, 6], [6, 6], [5, 7], [10, 8], [11, 8], [11, 9], [2, 11], [3, 11], [3, 12],
      [7, 12], [8, 12], [8, 13], [13, 13], [14, 13], [13, 14]
    ];
    lights.forEach(function (p, index) {
      paint(grid, p[0], p[1], index % 3 === 0 ? '#fff5bd' : index % 3 === 1 ? '#ffe078' : '#ffc447');
    });
    return grid;
  })();
  const melonSide = (function () {
    const grid = noise(['#6eaa37', '#7dbc43', '#5b9130', '#8ecb52', '#4e7e2b'], 261, [0.3, 0.25, 0.18, 0.15, 0.12]);
    [1, 5, 9, 13].forEach(function (x) {
      for (let y = 0; y < SIZE; y++) {
        if ((y + x) % 5 !== 0) paint(grid, x, y, '#3e6b25');
        if (y % 4 === 1) paint(grid, x + 1, y, '#a7df66');
      }
    });
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, '#94cf58');
      paint(grid, i, 15, '#365d21');
    }
    return grid;
  })();
  const melonTop = (function () {
    const grid = melonSide.map(function (row) {
      return row.slice();
    });
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const d = Math.max(Math.abs(x - 7), Math.abs(y - 7));
        if (d === 5 || d === 3) paint(grid, x, y, '#457727');
        if (d === 4) paint(grid, x, y, '#91d155');
        if (d <= 1) paint(grid, x, y, d === 0 ? '#756035' : '#4f6d27');
      }
    }
    paint(grid, 7, 7, '#9a7d45');
    paint(grid, 8, 8, '#4e6929');
    return grid;
  })();
  const hayBale = (function () {
    const grid = noise(['#d7b238', '#e5c34c', '#bd9427', '#f0d467', '#aa8321'], 271, [0.31, 0.24, 0.18, 0.14, 0.13]);
    for (let x = 0; x < SIZE; x++) {
      if (x % 3 === 0) {
        for (let y = 0; y < SIZE; y++) if (y % 4 !== 0) paint(grid, x, y, '#b38a27');
      }
    }
    [3, 4, 11, 12].forEach(function (y) {
      for (let x = 0; x < SIZE; x++) {
        paint(grid, x, y, y === 3 || y === 11 ? '#9d4c2c' : '#bb5a31');
        if ((x + y) % 4 === 0) paint(grid, x, y, '#d47740');
      }
    });
    for (let x = 0; x < SIZE; x++) {
      paint(grid, x, 0, '#f0d46c');
      paint(grid, x, 15, '#96711e');
    }
    return grid;
  })();
  const copperBlock = (function () {
    const grid = makeMetalGrid(
      281,
      ['#c36a39', '#d57d48', '#aa582e', '#e29159', '#954b29', '#cb7642'],
      '#ffc18f',
      '#ec9d68',
      '#78381f',
      '#934729'
    );
    const patina = [
      [2, 2], [3, 2], [2, 3], [12, 3], [13, 3], [13, 4],
      [5, 11], [6, 11], [5, 12], [11, 12], [12, 13], [11, 13]
    ];
    patina.forEach(function (p, index) {
      paint(grid, p[0], p[1], index % 3 === 0 ? '#67b69a' : '#4e9c82');
    });
    return grid;
  })();
  const slimeBlock = (function () {
    const grid = noise(['#71cf52', '#83dc64', '#5bb343', '#9cec7e', '#4d9c3b'], 291, [0.3, 0.25, 0.19, 0.15, 0.11]);
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, '#b4f49a');
      paint(grid, i, 15, '#3f8735');
      paint(grid, 0, i, '#96e77c');
      paint(grid, 15, i, '#3f8735');
    }
    [
      [3, 3, 4, 4], [9, 3, 4, 4], [3, 9, 4, 4], [9, 9, 4, 4]
    ].forEach(function (box) {
      for (let y = box[1]; y < box[1] + box[3]; y++) {
        for (let x = box[0]; x < box[0] + box[2]; x++) {
          paint(grid, x, y, '#58ac43');
          if (x === box[0] && y === box[1]) paint(grid, x, y, '#c1f7aa');
        }
      }
    });
    return grid;
  })();
  const honeyBlock = (function () {
    const grid = noise(['#eca930', '#f5bd45', '#d78d20', '#ffd56b', '#c77b18'], 301, [0.3, 0.25, 0.18, 0.15, 0.12]);
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, '#ffe28a');
      paint(grid, i, 15, '#ad681a');
      paint(grid, 0, i, '#ffd265');
      paint(grid, 15, i, '#ad681a');
    }
    [
      [3, 3], [4, 3], [3, 4], [10, 5], [11, 5], [11, 6], [6, 10], [7, 10], [6, 11], [12, 12], [13, 12]
    ].forEach(function (p, index) {
      paint(grid, p[0], p[1], index % 2 === 0 ? '#fff2b5' : '#ffd66f');
    });
    return grid;
  })();
  const noteBlock = (function () {
    const grid = makePlankGrid(311, ['#8f5c36', '#a66e41', '#7f5130', '#b47b4a', '#744a2d', '#9b653c']);
    for (let i = 0; i < SIZE; i++) {
      paint(grid, i, 0, '#4a2d1a');
      paint(grid, i, 15, '#4a2d1a');
      paint(grid, 0, i, '#4a2d1a');
      paint(grid, 15, i, '#4a2d1a');
    }
    const note = [
      [10, 3], [11, 3], [12, 3], [9, 4], [10, 4], [12, 4], [9, 5], [9, 6], [9, 7], [9, 8], [8, 9], [9, 9], [10, 9], [7, 10], [8, 10],
      [5, 6], [6, 6], [7, 6], [4, 7], [5, 7], [7, 7], [4, 8], [4, 9], [4, 10], [3, 11], [4, 11], [5, 11], [2, 12], [3, 12]
    ];
    note.forEach(function (p, index) {
      paint(grid, p[0], p[1], index < 16 ? '#f6e6b1' : '#6bd7e6');
    });
    return grid;
  })();
  const targetBlock = (function () {
    const grid = noise(['#f1e5bd', '#e9dbad', '#ead6a3', '#d8c58f'], 321, [0.36, 0.25, 0.22, 0.17]);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d < 1.7) paint(grid, x, y, (x + y) % 3 === 0 ? '#fff3c8' : '#df3c32');
        else if (d < 3.4) paint(grid, x, y, (x * 3 + y) % 5 === 0 ? '#f8efcf' : '#e8dcb3');
        else if (d < 5.2) paint(grid, x, y, (x + y * 2) % 4 === 0 ? '#f56858' : '#d43d33');
        else if (d < 6.8) paint(grid, x, y, (x + y) % 4 === 0 ? '#fbf4d9' : '#e6d7a8');
        else paint(grid, x, y, (x + y) % 5 === 0 ? '#d2af5c' : '#e3c576');
      }
    }
    return grid;
  })();

  function allFaces(grid) {
    const url = svgUrl(grid);
    return { front: url, back: url, right: url, left: url, top: url, bottom: url };
  }

  function sideTopFaces(side, top, bottom) {
    const sideUrl = svgUrl(side);
    const topUrl = svgUrl(top || side);
    const bottomUrl = svgUrl(bottom || side);
    return {
      front: sideUrl,
      back: sideUrl,
      right: sideUrl,
      left: sideUrl,
      top: topUrl,
      bottom: bottomUrl
    };
  }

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
    },
    stone: {
      id: 'stone',
      name: '石头',
      en: 'STONE',
      accent: '#9298a1',
      accent2: '#d2d7de',
      tex: allFaces(stoneClean)
    },
    dirt: {
      id: 'dirt',
      name: '泥土',
      en: 'DIRT',
      accent: '#a2714b',
      accent2: '#d9ad7d',
      tex: allFaces(dirtClean)
    },
    cobblestone: {
      id: 'cobblestone',
      name: '圆石',
      en: 'COBBLESTONE',
      accent: '#8c929c',
      accent2: '#c9ced5',
      tex: allFaces(cobble)
    },
    mossy_cobblestone: {
      id: 'mossy_cobblestone',
      name: '苔石',
      en: 'MOSSY COBBLESTONE',
      accent: '#7ab450',
      accent2: '#b5e784',
      tex: allFaces(mossyCobble)
    },
    oak_planks: {
      id: 'oak_planks',
      name: '橡木木板',
      en: 'OAK PLANKS',
      accent: '#c89257',
      accent2: '#efc892',
      tex: allFaces(oakPlanks)
    },
    oak_log: {
      id: 'oak_log',
      name: '橡木原木',
      en: 'OAK LOG',
      accent: '#9c7044',
      accent2: '#dab481',
      tex: sideTopFaces(oakLogSide, oakLogTop, oakLogTop)
    },
    birch_log: {
      id: 'birch_log',
      name: '白桦原木',
      en: 'BIRCH LOG',
      accent: '#d8d1bc',
      accent2: '#f7f1de',
      tex: sideTopFaces(birchLogSide, birchLogTop, birchLogTop)
    },
    crafting_table: {
      id: 'crafting_table',
      name: '工作台',
      en: 'CRAFTING TABLE',
      accent: '#b47b4a',
      accent2: '#f2c382',
      tex: {
        front: svgUrl(craftSide),
        back: svgUrl(craftSide),
        right: svgUrl(craftSide),
        left: svgUrl(craftSide),
        top: svgUrl(craftTop),
        bottom: svgUrl(oakPlanks)
      }
    },
    furnace: {
      id: 'furnace',
      name: '熔炉',
      en: 'FURNACE',
      accent: '#9a958e',
      accent2: '#ffb54c',
      tex: {
        front: svgUrl(furnaceFront),
        back: svgUrl(furnaceSide),
        right: svgUrl(furnaceSide),
        left: svgUrl(furnaceSide),
        top: svgUrl(stoneClean),
        bottom: svgUrl(furnaceSide)
      }
    },
    bookshelf: {
      id: 'bookshelf',
      name: '书架',
      en: 'BOOKSHELF',
      accent: '#b7784b',
      accent2: '#f0cf8e',
      tex: sideTopFaces(bookshelf, oakPlanks, oakPlanks)
    },
    bricks: {
      id: 'bricks',
      name: '红砖块',
      en: 'BRICKS',
      accent: '#b95a46',
      accent2: '#e8a28d',
      tex: allFaces(bricks)
    },
    glass: {
      id: 'glass',
      name: '玻璃',
      en: 'GLASS',
      accent: '#8ed8ee',
      accent2: '#e8fcff',
      tex: allFaces(glass)
    },
    ice: {
      id: 'ice',
      name: '冰块',
      en: 'ICE',
      accent: '#8cd9f0',
      accent2: '#d7f8ff',
      tex: allFaces(ice)
    },
    sand: {
      id: 'sand',
      name: '沙子',
      en: 'SAND',
      accent: '#e0cf8c',
      accent2: '#fff1c0',
      tex: allFaces(sand)
    },
    sandstone: {
      id: 'sandstone',
      name: '砂岩',
      en: 'SANDSTONE',
      accent: '#d9c48d',
      accent2: '#f6e7bd',
      tex: sideTopFaces(sandstone, sandstone, sandstone)
    },
    gravel: {
      id: 'gravel',
      name: '砂砾',
      en: 'GRAVEL',
      accent: '#969395',
      accent2: '#cfccca',
      tex: allFaces(gravel)
    },
    bedrock: {
      id: 'bedrock',
      name: '基岩',
      en: 'BEDROCK',
      accent: '#62656d',
      accent2: '#9b9fa8',
      tex: allFaces(bedrock)
    },
    iron_block: {
      id: 'iron_block',
      name: '铁块',
      en: 'BLOCK OF IRON',
      accent: '#d8dce1',
      accent2: '#ffffff',
      tex: allFaces(ironBlock)
    },
    lapis_block: {
      id: 'lapis_block',
      name: '青金石块',
      en: 'BLOCK OF LAPIS LAZULI',
      accent: '#3b75d9',
      accent2: '#8bb4fa',
      tex: allFaces(lapisBlock)
    },
    amethyst: {
      id: 'amethyst',
      name: '紫水晶块',
      en: 'BLOCK OF AMETHYST',
      accent: '#9d6ddd',
      accent2: '#e1cbff',
      tex: allFaces(amethyst)
    },
    coal_ore: {
      id: 'coal_ore',
      name: '煤矿石',
      en: 'COAL ORE',
      accent: '#555b65',
      accent2: '#c2c6ce',
      tex: allFaces(coalOre)
    },
    iron_ore: {
      id: 'iron_ore',
      name: '铁矿石',
      en: 'IRON ORE',
      accent: '#d5ad91',
      accent2: '#f8e6d4',
      tex: allFaces(ironOre)
    },
    gold_ore: {
      id: 'gold_ore',
      name: '金矿石',
      en: 'GOLD ORE',
      accent: '#f2bf39',
      accent2: '#fff0a3',
      tex: allFaces(goldOre)
    },
    emerald_ore: {
      id: 'emerald_ore',
      name: '绿宝石矿石',
      en: 'EMERALD ORE',
      accent: '#37d98a',
      accent2: '#c4ffdf',
      tex: allFaces(emeraldOre)
    },
    glowstone: {
      id: 'glowstone',
      name: '荧石',
      en: 'GLOWSTONE',
      accent: '#ffd46a',
      accent2: '#fff6c3',
      tex: allFaces(glowstone)
    },
    melon: {
      id: 'melon',
      name: '西瓜',
      en: 'MELON',
      accent: '#7dbc43',
      accent2: '#bff083',
      tex: sideTopFaces(melonSide, melonTop, melonSide)
    },
    hay_bale: {
      id: 'hay_bale',
      name: '干草块',
      en: 'HAY BALE',
      accent: '#e2bd43',
      accent2: '#ffe98e',
      tex: allFaces(hayBale)
    },
    copper_block: {
      id: 'copper_block',
      name: '铜块',
      en: 'BLOCK OF COPPER',
      accent: '#d57d48',
      accent2: '#ffc18f',
      tex: allFaces(copperBlock)
    },
    slime: {
      id: 'slime',
      name: '史莱姆块',
      en: 'SLIME BLOCK',
      accent: '#7fe25f',
      accent2: '#c7ffb3',
      tex: allFaces(slimeBlock)
    },
    honey: {
      id: 'honey',
      name: '蜂蜜块',
      en: 'HONEY BLOCK',
      accent: '#f5bd45',
      accent2: '#ffe6a2',
      tex: allFaces(honeyBlock)
    },
    note_block: {
      id: 'note_block',
      name: '音符盒',
      en: 'NOTE BLOCK',
      accent: '#a66e41',
      accent2: '#75e3ef',
      tex: sideTopFaces(noteBlock, oakPlanks, oakPlanks)
    },
    target: {
      id: 'target',
      name: '标靶',
      en: 'TARGET',
      accent: '#e45345',
      accent2: '#fff1c7',
      tex: allFaces(targetBlock)
    }
  };

  const ORDER = [
    'grass',
    'diamond',
    'gold',
    'tnt',
    'redstone',
    'pumpkin',
    'obsidian',
    'emerald',
    'stone',
    'dirt',
    'cobblestone',
    'mossy_cobblestone',
    'oak_planks',
    'oak_log',
    'birch_log',
    'crafting_table',
    'furnace',
    'bookshelf',
    'bricks',
    'glass',
    'ice',
    'sand',
    'sandstone',
    'gravel',
    'bedrock',
    'iron_block',
    'lapis_block',
    'amethyst',
    'coal_ore',
    'iron_ore',
    'gold_ore',
    'emerald_ore',
    'glowstone',
    'melon',
    'hay_bale',
    'copper_block',
    'slime',
    'honey',
    'note_block',
    'target'
  ];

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
