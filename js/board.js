/**
 * 连连看棋盘模型管理 - 数据布局、图集主题、洗牌与重力结算
 */

const THEMES = {
  fruit: {
    id: 'fruit',
    name: '鲜美果蔬',
    icons: ['🍎','🍌','🍇','🍓','🍉','🍒','🍍','🥝','🍑','🥑','🥥','🍊','🍋','🌽','🥕','🍄','🧀','🥐']
  },
  animal: {
    id: 'animal',
    name: '萌宠森林',
    icons: ['🐱','🐶','🐰','🦊','🐼','🐨','🐯','🦁','🐸','🐵','🐧','🦉','🦄','🐙','🐬','🦋','🦆','🦔']
  },
  cyber: {
    id: 'cyber',
    name: '赛博宝石',
    icons: ['💎','🔮','👑','💍','🪙','⚡','🌟','🪐','🍀','🌸','🔔','🎯','🎲','🚀','✨','🔥','🌙','💠']
  },
  mahjong: {
    id: 'mahjong',
    name: '国粹雀神',
    icons: ['🀄','🀅','🀆','🀇','🀈','🀉','🀊','🀋','🀌','🀍','🀎','🀏','🀐','🀑','🀒','🀓','🀔','🀕']
  }
};

class GameBoard {
  constructor(rows = 8, cols = 8, themeId = 'fruit') {
    this.rows = rows;
    this.cols = cols;
    this.totalRows = rows + 2;
    this.totalCols = cols + 2;
    this.themeId = themeId;
    this.grid = []; // totalRows x totalCols
    this.initEmptyGrid();
  }

  setTheme(themeId) {
    if (THEMES[themeId]) {
      this.themeId = themeId;
    }
  }

  getTheme() {
    return THEMES[this.themeId] || THEMES.fruit;
  }

  getIcon(val) {
    if (val <= 0) return '';
    const icons = this.getTheme().icons;
    return icons[(val - 1) % icons.length] || '❓';
  }

  initEmptyGrid() {
    this.grid = [];
    for (let r = 0; r < this.totalRows; r++) {
      this.grid[r] = new Array(this.totalCols).fill(0);
    }
  }

  /**
   * 生成一局保证有解的新棋盘
   * @param {number} typeCount 参与配对的种类数
   */
  generate(typeCount = 10) {
    this.initEmptyGrid();
    const totalPlayable = this.rows * this.cols;
    if (totalPlayable % 2 !== 0) {
      console.error('Playable tiles count must be even!');
    }

    const pairCount = totalPlayable / 2;
    const tiles = [];

    // 生成均匀分布的成对棋子
    for (let i = 0; i < pairCount; i++) {
      const type = (i % typeCount) + 1;
      tiles.push(type, type);
    }

    let attempts = 0;
    let solvable = false;

    while (!solvable && attempts < 100) {
      attempts++;
      // Fisher-Yates 洗牌
      for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
      }

      // 填充到棋盘内部网格 (1 ~ rows, 1 ~ cols)
      let idx = 0;
      for (let r = 1; r <= this.rows; r++) {
        for (let c = 1; c <= this.cols; c++) {
          this.grid[r][c] = tiles[idx++];
        }
      }

      if (Pathfinder.hasValidMove(this.grid)) {
        solvable = true;
      }
    }

    return solvable;
  }

  /**
   * 剩余棋子重新洗牌（保持有解）
   */
  shuffle() {
    const occupiedCells = [];
    const values = [];

    for (let r = 1; r <= this.rows; r++) {
      for (let c = 1; c <= this.cols; c++) {
        if (this.grid[r][c] > 0) {
          occupiedCells.push({ r, c });
          values.push(this.grid[r][c]);
        }
      }
    }

    if (values.length <= 2) return true; // 仅剩一对直接返回

    let attempts = 0;
    let solvable = false;

    while (!solvable && attempts < 80) {
      attempts++;
      for (let i = values.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [values[i], values[j]] = [values[j], values[i]];
      }

      for (let i = 0; i < occupiedCells.length; i++) {
        const { r, c } = occupiedCells[i];
        this.grid[r][c] = values[i];
      }

      if (Pathfinder.hasValidMove(this.grid)) {
        solvable = true;
      }
    }

    return solvable;
  }

  clearPair(p1, p2) {
    if (this.grid[p1.r] && this.grid[p1.r][p1.c] !== undefined) {
      this.grid[p1.r][p1.c] = 0;
    }
    if (this.grid[p2.r] && this.grid[p2.r][p2.c] !== undefined) {
      this.grid[p2.r][p2.c] = 0;
    }
  }

  getRemainingCount() {
    let count = 0;
    for (let r = 1; r <= this.rows; r++) {
      for (let c = 1; c <= this.cols; c++) {
        if (this.grid[r][c] > 0) count++;
      }
    }
    return count;
  }

  /**
   * 重力/位移结算逻辑
   * @param {'none' | 'gravity_down' | 'gravity_center'} mode
   * @returns {Array<{from: {r, c}, to: {r, c}, val: number}>} 移动的格子记录用于平滑动效
   */
  applyGravity(mode = 'none') {
    if (mode === 'none') return [];
    const moves = [];

    if (mode === 'gravity_down') {
      // 每一列向下掉落填补空缺
      for (let c = 1; c <= this.cols; c++) {
        let bottom = this.rows;
        for (let r = this.rows; r >= 1; r--) {
          if (this.grid[r][c] > 0) {
            if (bottom !== r) {
              this.grid[bottom][c] = this.grid[r][c];
              this.grid[r][c] = 0;
              moves.push({
                from: { r, c },
                to: { r: bottom, c },
                val: this.grid[bottom][c]
              });
            }
            bottom--;
          }
        }
      }
    } else if (mode === 'gravity_center') {
      // 向中心列靠拢
      const midCol = Math.floor(this.cols / 2);
      // 左半边向右移
      for (let r = 1; r <= this.rows; r++) {
        let target = midCol;
        for (let c = midCol; c >= 1; c--) {
          if (this.grid[r][c] > 0) {
            if (target !== c) {
              this.grid[r][target] = this.grid[r][c];
              this.grid[r][c] = 0;
              moves.push({ from: { r, c }, to: { r, c: target }, val: this.grid[r][target] });
            }
            target--;
          }
        }
      }
      // 右半边向左移
      for (let r = 1; r <= this.rows; r++) {
        let target = midCol + 1;
        for (let c = midCol + 1; c <= this.cols; c++) {
          if (this.grid[r][c] > 0) {
            if (target !== c) {
              this.grid[r][target] = this.grid[r][c];
              this.grid[r][c] = 0;
              moves.push({ from: { r, c }, to: { r, c: target }, val: this.grid[r][target] });
            }
            target++;
          }
        }
      }
    }

    return moves;
  }
}

window.GameBoard = GameBoard;
window.THEMES = THEMES;
