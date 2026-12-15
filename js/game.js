/**
 * 连连看核心玩法控制器 - 连击倍率、时间管理、道具施放与胜负结算
 */

const DIFFICULTY_CONFIG = {
  easy: {
    name: '新手入门',
    rows: 6,
    cols: 6,
    types: 6,
    time: 90,
    gravity: 'none'
  },
  medium: {
    name: '进阶挑战',
    rows: 8,
    cols: 8,
    types: 10,
    time: 120,
    gravity: 'none'
  },
  hard: {
    name: '大师模式',
    rows: 8,
    cols: 10,
    types: 14,
    time: 100,
    gravity: 'none'
  },
  gravity: {
    name: '重力模式',
    rows: 8,
    cols: 8,
    types: 8,
    time: 120,
    gravity: 'gravity_down'
  }
};

class GameController {
  constructor() {
    this.board = null;
    this.fx = null;
    this.sound = window.soundEngine;

    this.mode = 'medium';
    this.theme = localStorage.getItem('llk_theme') || 'fruit';

    this.score = 0;
    this.highScore = parseInt(localStorage.getItem(`llk_highscore_${this.mode}`) || '0', 10);
    this.combo = 0;
    this.comboTimeout = null;

    this.timeRemaining = 0;
    this.maxTime = 120;
    this.timerId = null;
    this.freezeUntil = 0;

    this.selected = null; // {r, c}
    this.hintPair = null;
    this.isMatching = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWon = false;

    // 道具存量
    this.props = {
      hints: 3,
      shuffles: 3,
      bombs: 2,
      freezes: 2
    };

    // 回调通知
    this.onUpdateHUD = null;
    this.onBoardRender = null;
    this.onGameOver = null;
    this.onGameWin = null;
    this.onAutoShuffle = null;
  }

  setFX(fx) {
    this.fx = fx;
  }

  startNewGame(mode = this.mode, theme = this.theme) {
    this.mode = mode;
    this.theme = theme;
    localStorage.setItem('llk_theme', theme);

    const cfg = DIFFICULTY_CONFIG[mode] || DIFFICULTY_CONFIG.medium;
    this.maxTime = cfg.time;
    this.timeRemaining = cfg.time;
    this.freezeUntil = 0;

    this.score = 0;
    this.highScore = parseInt(localStorage.getItem(`llk_highscore_${this.mode}`) || '0', 10);
    this.combo = 0;
    if (this.comboTimeout) clearTimeout(this.comboTimeout);

    this.selected = null;
    this.hintPair = null;
    this.isMatching = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWon = false;

    // 重置道具
    this.props = {
      hints: 3,
      shuffles: 3,
      bombs: 2,
      freezes: 2
    };

    // 初始化棋盘
    this.board = new GameBoard(cfg.rows, cfg.cols, this.theme);
    this.board.generate(cfg.types);

    this.startTimer();

    if (this.onBoardRender) this.onBoardRender();
    if (this.onUpdateHUD) this.onUpdateHUD();
  }

  startTimer() {
    if (this.timerId) clearInterval(this.timerId);
    const stepMs = 200;
    this.timerId = setInterval(() => {
      if (this.isPaused || this.isGameOver || this.isWon) return;

      const now = performance.now();
      if (now < this.freezeUntil) {
        // 处于冰冻时间，不扣除时间
        if (this.onUpdateHUD) this.onUpdateHUD();
        return;
      }

      this.timeRemaining = Math.max(0, this.timeRemaining - (stepMs / 1000));
      if (this.onUpdateHUD) this.onUpdateHUD();

      if (this.timeRemaining <= 0) {
        this.handleGameOver();
      }
    }, stepMs);
  }

  pause() {
    this.isPaused = true;
  }

  resume() {
    this.isPaused = false;
  }

  togglePause() {
    this.isPaused = !this.isPaused;
    return this.isPaused;
  }

  handleGameOver() {
    if (this.isGameOver || this.isWon) return;
    this.isGameOver = true;
    if (this.timerId) clearInterval(this.timerId);
    this.sound.playGameOver();
    if (this.onGameOver) this.onGameOver();
  }

  handleGameWin() {
    if (this.isGameOver || this.isWon) return;
    this.isWon = true;
    if (this.timerId) clearInterval(this.timerId);

    // 计算通关时间加分
    const timeBonus = Math.floor(this.timeRemaining * 15);
    this.score += timeBonus;

    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem(`llk_highscore_${this.mode}`, this.highScore);
    }

    this.sound.playWin();
    if (this.onUpdateHUD) this.onUpdateHUD();
    if (this.onGameWin) this.onGameWin(timeBonus);
  }

  /**
   * 点击棋盘格子
   */
  handleCellClick(r, c, cellElement) {
    if (this.isPaused || this.isGameOver || this.isWon || this.isMatching) return;
    const val = this.board.grid[r][c];
    if (val <= 0) return; // 点击了空白

    // 清除当前的提示高亮
    this.hintPair = null;

    // 第一次点击
    if (!this.selected) {
      this.selected = { r, c };
      this.sound.playSelect();
      if (this.onBoardRender) this.onBoardRender();
      return;
    }

    // 重复点击同一张
    if (this.selected.r === r && this.selected.c === c) {
      this.selected = null;
      this.sound.playClick();
      if (this.onBoardRender) this.onBoardRender();
      return;
    }

    const p1 = this.selected;
    const p2 = { r, c };
    const val1 = this.board.grid[p1.r][p1.c];
    const val2 = this.board.grid[p2.r][p2.c];

    // 图标不相同：切换选中
    if (val1 !== val2) {
      this.selected = { r, c };
      this.sound.playClick();
      if (this.onBoardRender) this.onBoardRender();
      return;
    }

    // 图标相同，开始寻路判断
    const path = Pathfinder.findPath(this.board.grid, p1, p2);
    if (!path) {
      // 无法连通
      this.sound.playInvalid();
      this.triggerShake(p1, p2);
      this.selected = { r, c };
      if (this.onBoardRender) this.onBoardRender();
      return;
    }

    // 成功连通！开始消除流程
    this.isMatching = true;
    this.selected = null;
    this.handleMatchSuccess(p1, p2, path);
  }

  handleMatchSuccess(p1, p2, path) {
    // 连击维护
    this.combo++;
    if (this.comboTimeout) clearTimeout(this.comboTimeout);
    this.comboTimeout = setTimeout(() => {
      this.combo = 0;
      if (this.onUpdateHUD) this.onUpdateHUD();
    }, 3200);

    // 计分
    const comboMultiplier = Math.min(4, 1 + (this.combo - 1) * 0.4);
    const addedScore = Math.floor(100 * comboMultiplier);
    this.score += addedScore;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem(`llk_highscore_${this.mode}`, this.highScore);
    }

    // 播放音效
    this.sound.playMatch(this.combo);

    // 计算连线折点的像素坐标
    const pixelPoints = path.map(pt => this.getTileCenterPixel(pt.r, pt.c));
    const p1Px = this.getTileCenterPixel(p1.r, p1.c);
    const p2Px = this.getTileCenterPixel(p2.r, p2.c);

    // 绘制激光连线
    const beamColors = ['#00f7ff', '#ff007f', '#ffe600', '#00ff99'];
    const beamColor = beamColors[(this.combo - 1) % beamColors.length];

    if (this.fx) {
      this.fx.drawBeam(pixelPoints, beamColor, () => {
        // 连线完成后消除方块并释放粒子
        this.board.clearPair(p1, p2);

        this.fx.spawnExplosion(p1Px.x, p1Px.y, beamColor, 20);
        this.fx.spawnExplosion(p2Px.x, p2Px.y, beamColor, 20);

        if (this.combo > 1) {
          const midX = (p1Px.x + p2Px.x) / 2;
          const midY = (p1Px.y + p2Px.y) / 2;
          this.fx.spawnFloatingText(midX, midY, `Combo x${this.combo}! +${addedScore}`, '#ffe600', 22);
        } else {
          this.fx.spawnFloatingText(p2Px.x, p2Px.y, `+${addedScore}`, '#00f7ff', 20);
        }

        // 处理重力机制
        const cfg = DIFFICULTY_CONFIG[this.mode];
        if (cfg && cfg.gravity !== 'none') {
          this.board.applyGravity(cfg.gravity);
        }

        this.isMatching = false;
        if (this.onBoardRender) this.onBoardRender();
        if (this.onUpdateHUD) this.onUpdateHUD();

        // 检查胜负与死局
        this.checkGameProgress();
      });
    } else {
      this.board.clearPair(p1, p2);
      this.isMatching = false;
      if (this.onBoardRender) this.onBoardRender();
      if (this.onUpdateHUD) this.onUpdateHUD();
      this.checkGameProgress();
    }
  }

  checkGameProgress() {
    if (this.board.getRemainingCount() === 0) {
      this.handleGameWin();
      return;
    }

    // 检查死局
    if (!Pathfinder.hasValidMove(this.board.grid)) {
      this.autoShuffleBoard();
    }
  }

  autoShuffleBoard() {
    this.sound.playShuffle();
    this.board.shuffle();
    if (this.onAutoShuffle) this.onAutoShuffle();
    if (this.onBoardRender) this.onBoardRender();
  }

  triggerShake(p1, p2) {
    const el1 = document.getElementById(`cell-${p1.r}-${p1.c}`);
    const el2 = document.getElementById(`cell-${p2.r}-${p2.c}`);
    [el1, el2].forEach(el => {
      if (el) {
        el.classList.add('shake-anim');
        setTimeout(() => el.classList.remove('shake-anim'), 350);
      }
    });
  }

  /**
   * 将棋盘网格行列换算为当前 Canvas / 容器内部的像素中心坐标
   * 严格保障外围通道在棋盘外专属轨道通行，绝不斜插穿透任何牌面
   */
  getTileCenterPixel(r, c) {
    const boardContainer = document.getElementById('board-container');
    const boardGrid = document.getElementById('board-grid');
    if (!boardContainer || !boardGrid) return { x: 0, y: 0 };

    const containerRect = boardContainer.getBoundingClientRect();
    const gridRect = boardGrid.getBoundingClientRect();

    const rows = this.board ? this.board.rows : 8;
    const cols = this.board ? this.board.cols : 8;

    // 1. 如果是棋盘内部格子且能在 DOM 中找到对应元素
    const cell = document.getElementById(`cell-${r}-${c}`);
    if (cell && r >= 1 && r <= rows && c >= 1 && c <= cols) {
      const cellRect = cell.getBoundingClientRect();
      return {
        x: cellRect.left - containerRect.left + cellRect.width / 2,
        y: cellRect.top - containerRect.top + cellRect.height / 2
      };
    }

    // 2. 如果是外围通道 (虚拟外边框 r=0, r=rows+1, c=0, c=cols+1)
    const topTrackY = Math.max(10, (gridRect.top - containerRect.top) / 2);
    const bottomTrackY = (gridRect.bottom - containerRect.top) + Math.max(10, (containerRect.bottom - gridRect.bottom) / 2);
    const leftTrackX = Math.max(10, (gridRect.left - containerRect.left) / 2);
    const rightTrackX = (gridRect.right - containerRect.left) + Math.max(10, (containerRect.right - gridRect.right) / 2);

    // 获取同列在 DOM 中的精准中心 X 坐标
    const getColCenterX = (targetCol) => {
      if (targetCol <= 0) return leftTrackX;
      if (targetCol > cols) return rightTrackX;
      const sampleColCell = document.getElementById(`cell-1-${targetCol}`) || 
                            document.getElementById(`cell-${rows}-${targetCol}`);
      if (sampleColCell) {
        const rect = sampleColCell.getBoundingClientRect();
        return rect.left - containerRect.left + rect.width / 2;
      }
      return gridRect.left - containerRect.left + (targetCol - 0.5) * (gridRect.width / cols);
    };

    // 获取同行在 DOM 中的精准中心 Y 坐标
    const getRowCenterY = (targetRow) => {
      if (targetRow <= 0) return topTrackY;
      if (targetRow > rows) return bottomTrackY;
      const sampleRowCell = document.getElementById(`cell-${targetRow}-1`) || 
                            document.getElementById(`cell-${targetRow}-${cols}`);
      if (sampleRowCell) {
        const rect = sampleRowCell.getBoundingClientRect();
        return rect.top - containerRect.top + rect.height / 2;
      }
      return gridRect.top - containerRect.top + (targetRow - 0.5) * (gridRect.height / rows);
    };

    let px = getColCenterX(c);
    let py = getRowCenterY(r);

    if (r <= 0) py = topTrackY;
    else if (r > rows) py = bottomTrackY;

    if (c <= 0) px = leftTrackX;
    else if (c > cols) px = rightTrackX;

    return { x: px, y: py };
  }

  // ===== 道具系统 =====

  useHint() {
    if (this.isPaused || this.isGameOver || this.isWon || this.props.hints <= 0) return false;
    const hint = Pathfinder.findHint(this.board.grid);
    if (!hint) {
      this.autoShuffleBoard();
      return false;
    }

    this.props.hints--;
    this.hintPair = hint;
    this.sound.playHint();

    if (this.onBoardRender) this.onBoardRender();
    if (this.onUpdateHUD) this.onUpdateHUD();
    return true;
  }

  useShuffle() {
    if (this.isPaused || this.isGameOver || this.isWon || this.props.shuffles <= 0) return false;
    this.props.shuffles--;
    this.board.shuffle();
    this.selected = null;
    this.hintPair = null;
    this.sound.playShuffle();

    if (this.onBoardRender) this.onBoardRender();
    if (this.onUpdateHUD) this.onUpdateHUD();
    return true;
  }

  useBomb() {
    if (this.isPaused || this.isGameOver || this.isWon || this.props.bombs <= 0) return false;
    const hint = Pathfinder.findHint(this.board.grid);
    if (!hint) return false;

    this.props.bombs--;
    this.sound.playBomb();

    // 立即炸毁该对方块
    const p1 = hint.p1;
    const p2 = hint.p2;
    const p1Px = this.getTileCenterPixel(p1.r, p1.c);
    const p2Px = this.getTileCenterPixel(p2.r, p2.c);

    if (this.fx) {
      this.fx.spawnExplosion(p1Px.x, p1Px.y, '#ff3b30', 30);
      this.fx.spawnExplosion(p2Px.x, p2Px.y, '#ff3b30', 30);
      this.fx.spawnFloatingText(p1Px.x, p1Px.y, '💥 BOOM!', '#ff3b30', 22);
    }

    this.board.clearPair(p1, p2);
    this.score += 80;

    const cfg = DIFFICULTY_CONFIG[this.mode];
    if (cfg && cfg.gravity !== 'none') {
      this.board.applyGravity(cfg.gravity);
    }

    if (this.onBoardRender) this.onBoardRender();
    if (this.onUpdateHUD) this.onUpdateHUD();

    this.checkGameProgress();
    return true;
  }

  useFreeze() {
    if (this.isPaused || this.isGameOver || this.isWon || this.props.freezes <= 0) return false;
    this.props.freezes--;
    // 增加 12 秒时间并给 5 秒冰冻倒计时
    this.timeRemaining = Math.min(this.maxTime, this.timeRemaining + 12);
    this.freezeUntil = performance.now() + 5000;
    this.sound.playFreeze();

    if (this.fx) {
      const w = this.fx.width / 2;
      const h = this.fx.height / 2;
      this.fx.spawnFloatingText(w, h, '❄️ 时间冻结 +12s!', '#00f7ff', 26);
    }

    if (this.onUpdateHUD) this.onUpdateHUD();
    return true;
  }
}

window.GameController = GameController;
window.DIFFICULTY_CONFIG = DIFFICULTY_CONFIG;
