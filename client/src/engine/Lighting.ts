import { castLightRay, type Vec2, type VisionStyleOption, type WallSegment } from '@ns13/shared';

export interface LightingParams {
  viewWidth: number;
  viewHeight: number;
  cameraX: number;
  cameraY: number;
  originX: number;
  originY: number;
  aimAngle: number;
  walls: readonly WallSegment[];
  visionStyle: VisionStyleOption;
  powerOutage: boolean;
  nightVision: boolean;
  cctvRadius?: number;
  blackoutStatic?: boolean;
}

/**
 * Offscreen Darkness Mask Engine:
 * Renders a deep darkness layer (`rgba(5, 8, 16, 0.94)`) onto a reusable offscreen canvas,
 * then punches out raycasted vision polygons using `destination-out`.
 * Raycasts test SOLID walls only—GLASS walls are ignored so light streams through glass!
 */
export class LightingEngine {
  private readonly maskCanvas: HTMLCanvasElement;
  private readonly maskCtx: CanvasRenderingContext2D;

  constructor() {
    this.maskCanvas = document.createElement('canvas');
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize offscreen lighting canvas');
    this.maskCtx = ctx;
  }

  private ensureSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (this.maskCanvas.width !== w || this.maskCanvas.height !== h) {
      this.maskCanvas.width = w;
      this.maskCanvas.height = h;
    }
  }

  private buildRayFan(
    ox: number,
    oy: number,
    walls: readonly WallSegment[],
    startAngle: number,
    endAngle: number,
    rays: number,
    maxDist: number
  ): Vec2[] {
    const pts: Vec2[] = [];
    const span = endAngle - startAngle;
    for (let i = 0; i <= rays; i++) {
      const angle = startAngle + (span * i) / rays;
      pts.push(castLightRay(ox, oy, angle, maxDist, walls));
    }
    return pts;
  }

  private punchPolygon(
    mctx: CanvasRenderingContext2D,
    oxScreen: number,
    oyScreen: number,
    worldPts: Vec2[],
    camOffsetX: number,
    camOffsetY: number,
    radius: number,
    includeOriginVertex: boolean,
    innerAlpha = 1
  ): void {
    mctx.save();
    mctx.globalCompositeOperation = 'destination-out';
    mctx.beginPath();
    if (includeOriginVertex) {
      mctx.moveTo(oxScreen, oyScreen);
      for (let i = 0; i < worldPts.length; i++) {
        mctx.lineTo(worldPts[i].x + camOffsetX, worldPts[i].y + camOffsetY);
      }
      mctx.closePath();
    } else if (worldPts.length > 0) {
      mctx.moveTo(worldPts[0].x + camOffsetX, worldPts[0].y + camOffsetY);
      for (let i = 1; i < worldPts.length; i++) {
        mctx.lineTo(worldPts[i].x + camOffsetX, worldPts[i].y + camOffsetY);
      }
      mctx.closePath();
    }

    const grad = mctx.createRadialGradient(oxScreen, oyScreen, radius * 0.14, oxScreen, oyScreen, radius);
    grad.addColorStop(0, `rgba(0, 0, 0, ${innerAlpha})`);
    grad.addColorStop(0.74, `rgba(0, 0, 0, ${innerAlpha * 0.92})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    mctx.fillStyle = grad;
    mctx.fill();
    mctx.restore();
  }

  renderDarknessMask(targetCtx: CanvasRenderingContext2D, params: LightingParams): void {
    const {
      viewWidth,
      viewHeight,
      cameraX,
      cameraY,
      originX,
      originY,
      aimAngle,
      walls,
      visionStyle,
      powerOutage,
      nightVision,
      cctvRadius,
      blackoutStatic
    } = params;

    this.ensureSize(viewWidth, viewHeight);
    const mctx = this.maskCtx;
    const camOffsetX = viewWidth / 2 - cameraX;
    const camOffsetY = viewHeight / 2 - cameraY;
    const oxScreen = originX + camOffsetX;
    const oyScreen = originY + camOffsetY;

    // Reset darkness overlay completely
    mctx.save();
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, viewWidth, viewHeight);
    mctx.fillStyle = powerOutage && !nightVision ? 'rgba(3, 5, 11, 0.97)' : 'rgba(5, 8, 16, 0.94)';
    mctx.fillRect(0, 0, viewWidth, viewHeight);
    mctx.restore();

    if (blackoutStatic) {
      // During blackout on CCTV, keep full darkness and draw subtle static snow
      targetCtx.drawImage(this.maskCanvas, 0, 0, viewWidth, viewHeight);
      return;
    }

    if (cctvRadius !== undefined) {
      const fan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 96, cctvRadius);
      this.punchPolygon(mctx, oxScreen, oyScreen, fan, camOffsetX, camOffsetY, cctvRadius, false, 0.96);
    } else if (nightVision) {
      // Antagonists & Rogue Agent: 340px 360deg dim night-vision (unaffected by blackout)
      const r = 340;
      const fan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 96, r);
      this.punchPolygon(mctx, oxScreen, oyScreen, fan, camOffsetX, camOffsetY, r, false, 0.92);
    } else if (visionStyle === 'classic_360') {
      const r = powerOutage ? 120 : 320;
      const fan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 96, r);
      this.punchPolygon(mctx, oxScreen, oyScreen, fan, camOffsetX, camOffsetY, r, false, 0.98);
    } else {
      // Hybrid Flashlight (Default):
      // 1) Personal 360deg awareness ring (130px normal / 75px blackout)
      const ringRadius = powerOutage ? 75 : 130;
      const ringFan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 64, ringRadius);
      this.punchPolygon(mctx, oxScreen, oyScreen, ringFan, camOffsetX, camOffsetY, ringRadius, false, 0.92);

      // 2) Directional 70-degree flashlight cone (420px normal / 180px blackout)
      const coneRadius = powerOutage ? 180 : 420;
      const halfArc = (35 * Math.PI) / 180;
      const coneFan = this.buildRayFan(
        originX,
        originY,
        walls,
        aimAngle - halfArc,
        aimAngle + halfArc,
        52,
        coneRadius
      );
      this.punchPolygon(mctx, oxScreen, oyScreen, coneFan, camOffsetX, camOffsetY, coneRadius, true, 1);
    }

    targetCtx.drawImage(this.maskCanvas, 0, 0, viewWidth, viewHeight);
  }
}
