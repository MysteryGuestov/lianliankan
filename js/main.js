/**
 * 连连看主程序入口 - UI渲染适配、交互事件绑定与弹窗管理
 */

document.addEventListener('DOMContentLoaded', () => {
  const game = new GameController();
  const canvas = document.getElementById('fx-canvas');
  const fx = new FXSystem(canvas);
  game.setFX(fx);

  // DOM 元素引用
  const boardGrid = document.getElementById('board-grid');
  const boardContainer = document.getElementById('board-container');
  const scoreVal = document.getElementById('val-score');
  const highScoreVal = document.getElementById('val-highscore');
  const timerBar = document.getElementById('timer-bar');
  const timerText = document.getElementById('timer-text');
  const comboBadge = document.getElementById('combo-badge');
  const comboText = document.getElementById('combo-text');
  const modeBadge = document.getElementById('mode-badge');

  // 道具按钮与角标
  const btnHint = document.getElementById('btn-hint');
  const countHint = document.getElementById('count-hint');
  const btnShuffle = document.getElementById('btn-shuffle');
  const countShuffle = document.getElementById('count-shuffle');
  const btnBomb = document.getElementById('btn-bomb');
  const countBomb = document.getElementById('count-bomb');
  const btnFreeze = document.getElementById('btn-freeze');
  const countFreeze = document.getElementById('count-freeze');

  // 控制按钮
  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');
  const btnSettings = document.getElementById('btn-settings');
  const btnHelp = document.getElementById('btn-help');

  // 弹窗元素
  const modalPause = document.getElementById('modal-pause');
  const modalWin = document.getElementById('modal-win');
  const modalGameOver = document.getElementById('modal-gameover');
  const modalSettings = document.getElementById('modal-settings');
  const modalHelp = document.getElementById('modal-help');

  // 更新静音按钮视觉
  function updateMuteButton() {
    btnMute.innerHTML = game.sound.muted ? '🔇' : '🔊';
    btnMute.title = game.sound.muted ? '开启音效' : '静音';
  }
  updateMuteButton();

  // 自适应计算网格单元格大小并绘制棋盘
  function renderBoard() {
    if (!game.board) return;
    const rows = game.board.rows;
    const cols = game.board.cols;

    // 根据屏幕容器计算适宜的单元格尺寸（考虑外边框通道空间）
    const maxBoardW = Math.min(window.innerWidth - 48, 720);
    const maxBoardH = Math.min(window.innerHeight - 300, 560);
    const containerPadding = 56; // 左右/上下各 28px 专属外围通道
    const cellSizeW = Math.floor((maxBoardW - (cols - 1) * 8 - containerPadding) / cols);
    const cellSizeH = Math.floor((maxBoardH - (rows - 1) * 8 - containerPadding) / rows);
    const cellSize = Math.max(30, Math.min(cellSizeW, cellSizeH, 60));

    boardGrid.style.gridTemplateColumns = `repeat(${cols}, ${cellSize}px)`;
    boardGrid.style.gridTemplateRows = `repeat(${rows}, ${cellSize}px)`;

    boardGrid.innerHTML = '';

    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        const val = game.board.grid[r][c];
        const cell = document.createElement('div');
        cell.id = `cell-${r}-${c}`;
        cell.className = 'tile-cell';
        cell.style.fontSize = `${Math.floor(cellSize * 0.56)}px`;

        if (val <= 0) {
          cell.classList.add('empty');
        } else {
          cell.textContent = game.board.getIcon(val);

          // 选中状态
          if (game.selected && game.selected.r === r && game.selected.c === c) {
            cell.classList.add('tile-selected');
          }

          // 提示状态
          if (game.hintPair) {
            const isP1 = game.hintPair.p1.r === r && game.hintPair.p1.c === c;
            const isP2 = game.hintPair.p2.r === r && game.hintPair.p2.c === c;
            if (isP1 || isP2) {
              cell.classList.add('tile-hint');
            }
          }

          // 点击交互
          cell.addEventListener('click', () => {
            game.handleCellClick(r, c, cell);
          });
        }

        boardGrid.appendChild(cell);
      }
    }

    // 更新 Canvas 尺寸
    setTimeout(() => fx.resizeCanvas(), 10);
  }

  // 更新 HUD 统计与道具
  function updateHUD() {
    scoreVal.textContent = game.score;
    highScoreVal.textContent = game.highScore;

    // 模式标签
    const cfg = DIFFICULTY_CONFIG[game.mode];
    if (modeBadge && cfg) {
      modeBadge.textContent = cfg.name;
    }

    // 倒计时进度条
    const pct = Math.max(0, Math.min(100, (game.timeRemaining / game.maxTime) * 100));
    timerBar.style.width = `${pct}%`;
    timerText.textContent = `${Math.ceil(game.timeRemaining)}s`;

    // 进度条样式
    timerBar.classList.remove('warning', 'frozen');
    if (performance.now() < game.freezeUntil) {
      timerBar.classList.add('frozen');
      timerText.textContent = `❄️ ${Math.ceil(game.timeRemaining)}s (已冻结)`;
    } else if (pct < 25) {
      timerBar.classList.add('warning');
    }

    // 连击指示
    if (game.combo > 1) {
      comboBadge.classList.remove('hidden');
      comboBadge.classList.add('combo-badge-active');
      comboText.textContent = `Combo x${game.combo}!`;
    } else {
      comboBadge.classList.add('hidden');
      comboBadge.classList.remove('combo-badge-active');
    }

    // 道具存量与禁用
    countHint.textContent = game.props.hints;
    btnHint.disabled = game.props.hints <= 0;

    countShuffle.textContent = game.props.shuffles;
    btnShuffle.disabled = game.props.shuffles <= 0;

    countBomb.textContent = game.props.bombs;
    btnBomb.disabled = game.props.bombs <= 0;

    countFreeze.textContent = game.props.freezes;
    btnFreeze.disabled = game.props.freezes <= 0;
  }

  // 绑定游戏主控回调
  game.onBoardRender = renderBoard;
  game.onUpdateHUD = updateHUD;

  game.onAutoShuffle = () => {
    boardGrid.classList.add('shuffle-anim-board');
    setTimeout(() => boardGrid.classList.remove('shuffle-anim-board'), 450);
    const midX = fx.width / 2;
    const midY = fx.height / 2;
    fx.spawnFloatingText(midX, midY, '🔀 无可用移动，已自动洗牌！', '#ffd700', 22);
  };

  game.onGameWin = (timeBonus) => {
    document.getElementById('win-score').textContent = game.score;
    document.getElementById('win-bonus').textContent = `+${timeBonus}`;
    modalWin.classList.add('active');
  };

  game.onGameOver = () => {
    document.getElementById('over-score').textContent = game.score;
    document.getElementById('over-high').textContent = game.highScore;
    modalGameOver.classList.add('active');
  };

  // 道具按钮点击
  btnHint.addEventListener('click', () => game.useHint());
  btnShuffle.addEventListener('click', () => {
    if (game.useShuffle()) {
      boardGrid.classList.add('shuffle-anim-board');
      setTimeout(() => boardGrid.classList.remove('shuffle-anim-board'), 450);
    }
  });
  btnBomb.addEventListener('click', () => game.useBomb());
  btnFreeze.addEventListener('click', () => game.useFreeze());

  // 控制按钮
  btnMute.addEventListener('click', () => {
    game.sound.setMuted(!game.sound.muted);
    updateMuteButton();
  });

  btnPause.addEventListener('click', () => {
    game.pause();
    modalPause.classList.add('active');
  });

  btnSettings.addEventListener('click', () => {
    game.pause();
    initSettingsModal();
    modalSettings.classList.add('active');
  });

  btnHelp.addEventListener('click', () => {
    game.pause();
    modalHelp.classList.add('active');
  });

  // 弹窗交互
  document.getElementById('btn-resume')?.addEventListener('click', () => {
    modalPause.classList.remove('active');
    game.resume();
  });

  document.getElementById('btn-restart-pause')?.addEventListener('click', () => {
    modalPause.classList.remove('active');
    game.startNewGame();
  });

  document.getElementById('btn-win-next')?.addEventListener('click', () => {
    modalWin.classList.remove('active');
    game.startNewGame();
  });

  document.getElementById('btn-over-retry')?.addEventListener('click', () => {
    modalGameOver.classList.remove('active');
    game.startNewGame();
  });

  document.querySelectorAll('.btn-close-modal').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const modal = e.target.closest('.modal-overlay');
      if (modal) {
        modal.classList.remove('active');
        if (!game.isGameOver && !game.isWon) game.resume();
      }
    });
  });

  // 设置弹窗逻辑
  function initSettingsModal() {
    // 难度按钮
    const diffContainer = document.getElementById('difficulty-options');
    diffContainer.innerHTML = '';
    Object.keys(DIFFICULTY_CONFIG).forEach(key => {
      const cfg = DIFFICULTY_CONFIG[key];
      const btn = document.createElement('button');
      btn.className = `chip-btn ${game.mode === key ? 'active' : ''}`;
      btn.textContent = `${cfg.name} (${cfg.rows}×${cfg.cols})`;
      btn.addEventListener('click', () => {
        diffContainer.querySelectorAll('.chip-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        game.mode = key;
      });
      diffContainer.appendChild(btn);
    });

    // 主题按钮
    const themeContainer = document.getElementById('theme-options');
    themeContainer.innerHTML = '';
    Object.keys(THEMES).forEach(key => {
      const th = THEMES[key];
      const btn = document.createElement('button');
      btn.className = `chip-btn ${game.theme === key ? 'active' : ''}`;
      btn.textContent = `${th.icons[0]} ${th.name}`;
      btn.addEventListener('click', () => {
        themeContainer.querySelectorAll('.chip-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        game.theme = key;
      });
      themeContainer.appendChild(btn);
    });
  }

  document.getElementById('btn-save-settings')?.addEventListener('click', () => {
    modalSettings.classList.remove('active');
    game.startNewGame(game.mode, game.theme);
  });

  // 键盘快捷键支持
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'h') {
      game.useHint();
    } else if (key === 's') {
      if (game.useShuffle()) {
        boardGrid.classList.add('shuffle-anim-board');
        setTimeout(() => boardGrid.classList.remove('shuffle-anim-board'), 450);
      }
    } else if (key === 'b') {
      game.useBomb();
    } else if (key === 'f') {
      game.useFreeze();
    } else if (key === ' ') {
      e.preventDefault();
      if (!modalWin.classList.contains('active') && !modalGameOver.classList.contains('active')) {
        const isPaused = game.togglePause();
        if (isPaused) modalPause.classList.add('active');
        else modalPause.classList.remove('active');
      }
    } else if (key === 'escape') {
      document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
      if (!game.isGameOver && !game.isWon) game.resume();
    }
  });

  // 响应视口缩放
  window.addEventListener('resize', () => {
    renderBoard();
  });

  // 启动游戏
  game.startNewGame();
});
