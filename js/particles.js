/**
 * 特效与粒子渲染系统 - Canvas 动态激光折线、高光粒子爆炸与连击浮字
 */

class FXSystem {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.floatingTexts = [];
    this.activeBeams = [];
    this.animating = false;
    this.resizeCanvas = this.resizeCanvas.bind(this);
    window.addEventListener('resize', this.resizeCanvas);
    this.resizeCanvas();
    this.startLoop();
  }

  resizeCanvas() {
    if (!this.canvas) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height}px`;
    this.ctx.resetTransform?.();
    this.ctx.scale(dpr, dpr);
    this.width = rect.width;
    this.height = rect.height;
  }

  startLoop() {
    if (this.animating) return;
    this.animating = true;
    const loop = () => {
      this.updateAndDraw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /**
   * 绘制能量激光折线
   * @param {Array<{x: number, y: number}>} points 像素坐标点
   * @param {string} color 主色调
   * @param {Function} onComplete
   */
  drawBeam(points, color = '#00f0ff', onComplete = null) {
    if (!points || points.length < 2) {
      if (onComplete) onComplete();
      return;
    }

    const beam = {
      points,
      color,
      progress: 0, // 0 to 1
      duration: 220, // ms
      startTime: performance.now(),
      onComplete,
      done: false
    };

    this.activeBeams.push(beam);
  }

  /**
   * 棋子消除爆炸粒子
   */
  spawnExplosion(x, y, color = '#00f7ff', count = 22) {
    const palette = [color, '#ffffff', '#ff007f', '#ffe600'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 4 + 2.5,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1,
        decay: Math.random() * 0.025 + 0.02,
        gravity: 0.15
      });
    }
  }

  /**
   * 浮动文字特效 (例如 "+100", "Combo x2!")
   */
  spawnFloatingText(x, y, text, color = '#ffe600', fontSize = 24) {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      fontSize,
      alpha: 1,
      vy: -1.8,
      scale: 0.6,
      targetScale: 1.2,
      decay: 0.022
    });
  }

  updateAndDraw() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    const now = performance.now();

    // 1. 绘制激光折线
    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const beam = this.activeBeams[i];
      const elapsed = now - beam.startTime;
      beam.progress = Math.min(1, elapsed / beam.duration);

      const pts = beam.points;
      if (pts.length >= 2) {
        this.ctx.save();
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';

        // 计算当前线段绘制的截止长度
        const totalSegments = pts.length - 1;
        const currentSegmentProgress = beam.progress * totalSegments;
        const activeSegmentIdx = Math.min(Math.floor(currentSegmentProgress), totalSegments - 1);
        const segmentT = currentSegmentProgress - activeSegmentIdx;

        // 外部流光光晕
        this.ctx.shadowBlur = 18;
        this.ctx.shadowColor = beam.color;
        this.ctx.strokeStyle = beam.color;
        this.ctx.lineWidth = 6;
        this.ctx.globalAlpha = 1 - beam.progress * 0.3;

        this.ctx.beginPath();
        this.ctx.moveTo(pts[0].x, pts[0].y);

        for (let s = 0; s < activeSegmentIdx; s++) {
          this.ctx.lineTo(pts[s + 1].x, pts[s + 1].y);
        }

        const pStart = pts[activeSegmentIdx];
        const pEnd = pts[activeSegmentIdx + 1];
        const curX = pStart.x + (pEnd.x - pStart.x) * segmentT;
        const curY = pStart.y + (pEnd.y - pStart.y) * segmentT;
        this.ctx.lineTo(curX, curY);
        this.ctx.stroke();

        // 核心亮白光束
        this.ctx.shadowBlur = 6;
        this.ctx.shadowColor = '#ffffff';
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 2.5;
        this.ctx.stroke();

        // 转折点高亮环
        for (let k = 0; k <= activeSegmentIdx; k++) {
          this.ctx.beginPath();
          this.ctx.arc(pts[k].x, pts[k].y, 4, 0, Math.PI * 2);
          this.ctx.fillStyle = '#ffffff';
          this.ctx.fill();
        }

        this.ctx.restore();
      }

      if (beam.progress >= 1 && !beam.done) {
        beam.done = true;
        if (beam.onComplete) beam.onComplete();
        this.activeBeams.splice(i, 1);
      }
    }

    // 2. 更新与绘制粒子
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.98;
      p.alpha -= p.decay;
      p.size = Math.max(0.5, p.size * 0.97);

      if (p.alpha <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.globalAlpha = p.alpha;
      this.ctx.fillStyle = p.color;
      this.ctx.shadowBlur = 8;
      this.ctx.shadowColor = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    }

    // 3. 更新与绘制浮动文字
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i];
      t.y += t.vy;
      t.alpha -= t.decay;
      if (t.scale < t.targetScale) {
        t.scale += 0.1;
      }

      if (t.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.globalAlpha = t.alpha;
      this.ctx.font = `bold ${t.fontSize}px 'Outfit', 'Inter', -apple-system, sans-serif`;
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillStyle = t.color;
      this.ctx.shadowBlur = 12;
      this.ctx.shadowColor = t.color;

      this.ctx.save();
      this.ctx.translate(t.x, t.y);
      this.ctx.scale(t.scale, t.scale);
      this.ctx.fillText(t.text, 0, 0);
      this.ctx.restore();

      this.ctx.restore();
    }
  }
}

window.FXSystem = FXSystem;
