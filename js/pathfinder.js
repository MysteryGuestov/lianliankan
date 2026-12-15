/**
 * 连连看核心寻路引擎 - 最多2折（3段线段）折线算法
 * 棋盘规格为 (rows + 2) x (cols + 2)，外围均为0（虚拟边框通道）
 */

class Pathfinder {
  /**
   * 检查两点是否在同一直线上且中间无障碍物
   * 注意：仅检查中间点，不检查端点自身
   */
  static isStraightClear(board, p1, p2) {
    if (p1.r === p2.r) {
      const minCol = Math.min(p1.c, p2.c);
      const maxCol = Math.max(p1.c, p2.c);
      for (let c = minCol + 1; c < maxCol; c++) {
        if (board[p1.r][c] !== 0) {
          return false;
        }
      }
      return true;
    }

    if (p1.c === p2.c) {
      const minRow = Math.min(p1.r, p2.r);
      const maxRow = Math.max(p1.r, p2.r);
      for (let r = minRow + 1; r < maxRow; r++) {
        if (board[r][p1.c] !== 0) {
          return false;
        }
      }
      return true;
    }

    return false;
  }

  /**
   * 查找 p1 与 p2 之间的连线路径
   * @param {Array<Array<number>>} board 
   * @param {{r: number, c: number}} p1 
   * @param {{r: number, c: number}} p2 
   * @returns {Array<{r: number, c: number}> | null} 拐点序列，失败返回 null
   */
  static findPath(board, p1, p2) {
    if (!p1 || !p2) return null;
    if (p1.r === p2.r && p1.c === p2.c) return null;

    const val1 = board[p1.r][p1.c];
    const val2 = board[p2.r][p2.c];
    if (val1 === 0 || val2 === 0 || val1 !== val2) return null;

    const totalRows = board.length;
    const totalCols = board[0].length;

    // 1. 直线连接 (0折)
    if ((p1.r === p2.r || p1.c === p2.c) && this.isStraightClear(board, p1, p2)) {
      return this.cleanPath([p1, p2]);
    }

    // 2. 一个拐点连接 (1折)
    const corner1 = { r: p1.r, c: p2.c };
    const corner2 = { r: p2.r, c: p1.c };

    if (board[corner1.r][corner1.c] === 0 &&
        this.isStraightClear(board, p1, corner1) &&
        this.isStraightClear(board, corner1, p2)) {
      return this.cleanPath([p1, corner1, p2]);
    }

    if (board[corner2.r][corner2.c] === 0 &&
        this.isStraightClear(board, p1, corner2) &&
        this.isStraightClear(board, corner2, p2)) {
      return this.cleanPath([p1, corner2, p2]);
    }

    // 3. 两个拐点连接 (2折)
    // 沿垂直方向发射探测光线 (向上和向下)
    for (let r = p1.r - 1; r >= 0; r--) {
      if (board[r][p1.c] !== 0) break; // 遇到障碍停止
      const turn1 = { r, c: p1.c };
      const turn2 = { r, c: p2.c };
      if ((board[turn2.r][turn2.c] === 0 || (turn2.r === p2.r && turn2.c === p2.c)) &&
          this.isStraightClear(board, turn1, turn2) &&
          this.isStraightClear(board, turn2, p2)) {
        return this.cleanPath([p1, turn1, turn2, p2]);
      }
    }

    for (let r = p1.r + 1; r < totalRows; r++) {
      if (board[r][p1.c] !== 0) break;
      const turn1 = { r, c: p1.c };
      const turn2 = { r, c: p2.c };
      if ((board[turn2.r][turn2.c] === 0 || (turn2.r === p2.r && turn2.c === p2.c)) &&
          this.isStraightClear(board, turn1, turn2) &&
          this.isStraightClear(board, turn2, p2)) {
        return this.cleanPath([p1, turn1, turn2, p2]);
      }
    }

    // 沿水平方向发射探测光线 (向左和向右)
    for (let c = p1.c - 1; c >= 0; c--) {
      if (board[p1.r][c] !== 0) break;
      const turn1 = { r: p1.r, c };
      const turn2 = { r: p2.r, c };
      if ((board[turn2.r][turn2.c] === 0 || (turn2.r === p2.r && turn2.c === p2.c)) &&
          this.isStraightClear(board, turn1, turn2) &&
          this.isStraightClear(board, turn2, p2)) {
        return this.cleanPath([p1, turn1, turn2, p2]);
      }
    }

    for (let c = p1.c + 1; c < totalCols; c++) {
      if (board[p1.r][c] !== 0) break;
      const turn1 = { r: p1.r, c };
      const turn2 = { r: p2.r, c };
      if ((board[turn2.r][turn2.c] === 0 || (turn2.r === p2.r && turn2.c === p2.c)) &&
          this.isStraightClear(board, turn1, turn2) &&
          this.isStraightClear(board, turn2, p2)) {
        return this.cleanPath([p1, turn1, turn2, p2]);
      }
    }

    return null;
  }

  /**
   * 清理折线路径：去除相邻重复点与共线中间点，确保线段平直
   */
  static cleanPath(path) {
    if (!path || path.length < 2) return path;

    // 1. 去除相邻重复点
    const dedupe = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const prev = dedupe[dedupe.length - 1];
      const cur = path[i];
      if (prev.r === cur.r && prev.c === cur.c) continue;
      dedupe.push(cur);
    }

    // 2. 去除共线中间点 (如 (1,1)->(1,2)->(1,5) 简化为 (1,1)->(1,5))
    const simplified = [dedupe[0]];
    for (let i = 1; i < dedupe.length - 1; i++) {
      const prev = simplified[simplified.length - 1];
      const cur = dedupe[i];
      const next = dedupe[i + 1];
      const isCollinear = (prev.r === cur.r && cur.r === next.r) ||
                          (prev.c === cur.c && cur.c === next.c);
      if (!isCollinear) {
        simplified.push(cur);
      }
    }
    if (dedupe.length > 1) {
      simplified.push(dedupe[dedupe.length - 1]);
    }

    return simplified;
  }

  /**
   * 全局查找任意一对可消除的棋子
   * @param {Array<Array<number>>} board 
   * @returns {{p1: {r, c}, p2: {r, c}, path: Array<{r, c}>} | null}
   */
  static findHint(board) {
    const totalRows = board.length;
    const totalCols = board[0].length;
    const tilesByType = new Map();

    // 收集所有现有非空棋子位置
    for (let r = 1; r < totalRows - 1; r++) {
      for (let c = 1; c < totalCols - 1; c++) {
        const val = board[r][c];
        if (val > 0) {
          if (!tilesByType.has(val)) {
            tilesByType.set(val, []);
          }
          tilesByType.get(val).push({ r, c });
        }
      }
    }

    // 在同类型棋子间寻找可达路径
    for (const [val, positions] of tilesByType.entries()) {
      const len = positions.length;
      for (let i = 0; i < len; i++) {
        for (let j = i + 1; j < len; j++) {
          const p1 = positions[i];
          const p2 = positions[j];
          const path = this.findPath(board, p1, p2);
          if (path) {
            return { p1, p2, path, val };
          }
        }
      }
    }

    return null;
  }

  /**
   * 检查当前棋盘是否存在可用移动（用于死局检测）
   */
  static hasValidMove(board) {
    return this.findHint(board) !== null;
  }
}

window.Pathfinder = Pathfinder;
