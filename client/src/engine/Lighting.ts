import { castLightRay, hasLineOfSight, type Vec2, type VisionStyleOption, type WallSegment } from '@ns13/shared';

export interface LightingParams {
  viewWidth: number;
  viewHeight: number;
  cameraX: number;
  cameraY: number;
  zoom?: number;
  originX: number;
  originY: number;
  aimAngle: number;
  walls: readonly WallSegment[];
  visionStyle: VisionStyleOption;
  powerOutage: boolean;
  nightVision: boolean;
  /** Shrinks normal vision for dark rooms and low battery (1 = full). */
  visionScale?: number;
  cctvRadius?: number;
  blackoutStatic?: boolean;
}

const CONE_HALF_ARC = (35 * Math.PI) / 180;

/** Radius seen in every direction, plus the longer flashlight cone when there is one. */
function visionShape(p: LightingParams): { ring: number; cone: number } {
  if (p.cctvRadius !== undefined) return { ring: p.cctvRadius, cone: 0 };
  if (p.nightVision) return { ring: 340, cone: 0 };
  const scale = p.visionScale ?? 1;
  if (p.visionStyle === 'classic_360') return { ring: (p.powerOutage ? 120 : 320) * scale, cone: 0 };
  return { ring: p.powerOutage ? 75 : 130, cone: (p.powerOutage ? 180 : 420) * scale };
}

/** Whether a world point is inside the area the darkness mask leaves visible. */
export function isInVision(p: LightingParams, x: number, y: number): boolean {
  if (p.blackoutStatic) return false;
  const dx = x - p.originX;
  const dy = y - p.originY;
  const dist = Math.hypot(dx, dy);
  const { ring, cone } = visionShape(p);
  if (dist > ring) {
    const off = Math.atan2(dy, dx) - p.aimAngle;
    if (dist > cone || Math.cos(off) < Math.cos(CONE_HALF_ARC)) return false;
  }
  return hasLineOfSight(p.originX, p.originY, x, y, p.walls);
}

/**
 * Offscreen Darkness Mask Engine:
 * Renders a deep darkness layer (`rgba(4, 7, 15, 0.94)`) onto a reusable offscreen canvas,
 * then punches out raycasted vision polygons using `destination-out` (with zoom support).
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

  private traceWorldPolygon(
    ctx: CanvasRenderingContext2D,
    oxScreen: number,
    oyScreen: number,
    worldPts: Vec2[],
    cameraX: number,
    cameraY: number,
    halfW: number,
    halfH: number,
    zoom: number,
    includeOriginVertex: boolean
  ): void {
    ctx.beginPath();
    if (includeOriginVertex) {
      ctx.moveTo(oxScreen, oyScreen);
      for (let i = 0; i < worldPts.length; i++) {
        ctx.lineTo(
          (worldPts[i].x - cameraX) * zoom + halfW,
          (worldPts[i].y - cameraY) * zoom + halfH
        );
      }
      ctx.closePath();
    } else if (worldPts.length > 0) {
      ctx.moveTo(
        (worldPts[0].x - cameraX) * zoom + halfW,
        (worldPts[0].y - cameraY) * zoom + halfH
      );
      for (let i = 1; i < worldPts.length; i++) {
        ctx.lineTo(
          (worldPts[i].x - cameraX) * zoom + halfW,
          (worldPts[i].y - cameraY) * zoom + halfH
        );
      }
      ctx.closePath();
    }
  }

  private punchPolygon(
    mctx: CanvasRenderingContext2D,
    oxScreen: number,
    oyScreen: number,
    worldPts: Vec2[],
    cameraX: number,
    cameraY: number,
    halfW: number,
    halfH: number,
    zoom: number,
    radiusWorld: number,
    includeOriginVertex: boolean,
    innerAlpha = 1
  ): void {
    const rScreen = radiusWorld * zoom;
    mctx.save();
    mctx.globalCompositeOperation = 'destination-out';
    this.traceWorldPolygon(
      mctx,
      oxScreen,
      oyScreen,
      worldPts,
      cameraX,
      cameraY,
      halfW,
      halfH,
      zoom,
      includeOriginVertex
    );

    const grad = mctx.createRadialGradient(oxScreen, oyScreen, rScreen * 0.14, oxScreen, oyScreen, rScreen);
    grad.addColorStop(0, `rgba(0, 0, 0, ${innerAlpha})`);
    grad.addColorStop(0.74, `rgba(0, 0, 0, ${innerAlpha * 0.94})`);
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
      zoom = 1,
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
    const halfW = viewWidth / 2;
    const halfH = viewHeight / 2;
    const oxScreen = (originX - cameraX) * zoom + halfW;
    const oyScreen = (originY - cameraY) * zoom + halfH;

    // Reset darkness overlay
    mctx.save();
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, viewWidth, viewHeight);
    mctx.fillStyle = powerOutage && !nightVision ? 'rgba(3, 5, 11, 0.97)' : 'rgba(4, 7, 15, 0.93)';
    mctx.fillRect(0, 0, viewWidth, viewHeight);
    mctx.restore();

    if (blackoutStatic) {
      targetCtx.drawImage(this.maskCanvas, 0, 0, viewWidth, viewHeight);
      return;
    }

    const shape = visionShape(params);
    let coneFanForGlow: Vec2[] | null = null;
    let coneRadiusForGlow = 0;

    if (cctvRadius !== undefined) {
      const fan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 96, cctvRadius);
      this.punchPolygon(mctx, oxScreen, oyScreen, fan, cameraX, cameraY, halfW, halfH, zoom, cctvRadius, false, 0.97);
    } else if (nightVision) {
      const r = shape.ring;
      const fan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 96, r);
      this.punchPolygon(mctx, oxScreen, oyScreen, fan, cameraX, cameraY, halfW, halfH, zoom, r, false, 0.94);
    } else if (visionStyle === 'classic_360') {
      const r = shape.ring;
      const fan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 96, r);
      this.punchPolygon(mctx, oxScreen, oyScreen, fan, cameraX, cameraY, halfW, halfH, zoom, r, false, 0.98);
    } else {
      // Hybrid Flashlight (Default):
      const ringRadius = shape.ring;
      const ringFan = this.buildRayFan(originX, originY, walls, 0, Math.PI * 2, 64, ringRadius);
      this.punchPolygon(mctx, oxScreen, oyScreen, ringFan, cameraX, cameraY, halfW, halfH, zoom, ringRadius, false, 0.93);

      const coneRadius = shape.cone;
      const coneFan = this.buildRayFan(
        originX,
        originY,
        walls,
        aimAngle - CONE_HALF_ARC,
        aimAngle + CONE_HALF_ARC,
        56,
        coneRadius
      );
      this.punchPolygon(mctx, oxScreen, oyScreen, coneFan, cameraX, cameraY, halfW, halfH, zoom, coneRadius, true, 1);
      coneFanForGlow = coneFan;
      coneRadiusForGlow = coneRadius;
    }

    targetCtx.drawImage(this.maskCanvas, 0, 0, viewWidth, viewHeight);

    // Subtle warm volumetric beam tint inside the Hybrid Flashlight cone
    if (coneFanForGlow && coneRadiusForGlow > 0) {
      const rScreen = coneRadiusForGlow * zoom;
      targetCtx.save();
      this.traceWorldPolygon(
        targetCtx,
        oxScreen,
        oyScreen,
        coneFanForGlow,
        cameraX,
        cameraY,
        halfW,
        halfH,
        zoom,
        true
      );
      const beamGrad = targetCtx.createRadialGradient(oxScreen, oyScreen, 8, oxScreen, oyScreen, rScreen);
      beamGrad.addColorStop(0, powerOutage ? 'rgba(253, 224, 71, 0.12)' : 'rgba(224, 242, 254, 0.1)');
      beamGrad.addColorStop(0.65, powerOutage ? 'rgba(253, 224, 71, 0.04)' : 'rgba(186, 230, 253, 0.04)');
      beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      targetCtx.fillStyle = beamGrad;
      targetCtx.fill();
      targetCtx.restore();
    }
  }
}
