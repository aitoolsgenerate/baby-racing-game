import * as THREE from 'three';
import { TrackId } from './types';

export interface TrackSample {
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number;
}

export interface ClosestTrackInfo {
  t: number;
  index: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  lateralOffset: number;
  distanceSq: number;
  curvature: number;
}

export class TrackSampler {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly samples: TrackSample[] = [];
  public readonly totalLength: number;
  public readonly sampleCount = 360;
  public readonly boundsRadius: number;

  constructor(waypoints: THREE.Vector3[]) {
    this.curve = new THREE.CatmullRomCurve3(waypoints, true, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();

    const up = new THREE.Vector3(0, 1, 0);
    let maxR = 10;

    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
      const r = Math.hypot(point.x, point.z);
      if (r > maxR) maxR = r;
      this.samples.push({ t, point, tangent, right, curvature: 0 });
    }
    this.boundsRadius = maxR + 20;

    // Compute curvature for AI lookahead braking
    for (let i = 0; i < this.sampleCount; i++) {
      const prev = this.samples[(i - 4 + this.sampleCount) % this.sampleCount];
      const next = this.samples[(i + 4) % this.sampleCount];
      const dot = THREE.MathUtils.clamp(prev.tangent.dot(next.tangent), -1, 1);
      this.samples[i].curvature = Math.acos(dot);
    }
  }

  public getSampleAtT(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.sampleCount) % this.sampleCount;
    return this.samples[idx];
  }

  public findClosest(pos: THREE.Vector3, hintIndex?: number): ClosestTrackInfo {
    const n = this.sampleCount;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined) {
      // Search local window first
      const windowRadius = 28;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + n) % n;
        const p = this.samples[idx].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      // Fallback global search if car jumped far
      if (bestDistSq > 1600) {
        bestDistSq = Infinity;
        for (let i = 0; i < n; i++) {
          const p = this.samples[i].point;
          const dx = pos.x - p.x;
          const dz = pos.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = i;
          }
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        const p = this.samples[i].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const s = this.samples[bestIdx];
    const nextS = this.samples[(bestIdx + 1) % n];
    const seg = new THREE.Vector3().subVectors(nextS.point, s.point);
    const segLenSq = seg.lengthSq() || 1;
    const rel = new THREE.Vector3().subVectors(pos, s.point);
    const alpha = THREE.MathUtils.clamp(rel.dot(seg) / segLenSq, 0, 1);

    const interpPoint = s.point.clone().lerp(nextS.point, alpha);
    const interpTangent = s.tangent.clone().lerp(nextS.tangent, alpha).normalize();
    const interpRight = new THREE.Vector3(
      -interpTangent.z,
      0,
      interpTangent.x,
    ).normalize();
    const dx = pos.x - interpPoint.x;
    const dz = pos.z - interpPoint.z;
    const lateralOffset = dx * interpRight.x + dz * interpRight.z;

    return {
      t: ((bestIdx + alpha) / n) % 1,
      index: bestIdx,
      point: interpPoint,
      tangent: interpTangent,
      right: interpRight,
      lateralOffset,
      distanceSq: dx * dx + dz * dz,
      curvature: s.curvature,
    };
  }
}

export function getTrackWaypoints(trackId: TrackId): THREE.Vector3[] {
  switch (trackId) {
    case 'baby_city':
      return [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.2, -95),
        new THREE.Vector3(45, 2.2, -160),
        new THREE.Vector3(125, 3.0, -155),
        new THREE.Vector3(175, 1.0, -90),
        new THREE.Vector3(150, 0.2, -15),
        new THREE.Vector3(95, 1.2, 35),
        new THREE.Vector3(145, 3.5, 105),
        new THREE.Vector3(95, 2.4, 165),
        new THREE.Vector3(15, 0.6, 145),
        new THREE.Vector3(-12, 0.2, 80),
      ];
    case 'cartoon_jungle':
      return [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-10, 1.5, -90),
        new THREE.Vector3(35, 5.5, -155),
        new THREE.Vector3(115, 6.2, -145),
        new THREE.Vector3(155, 2.5, -80),
        new THREE.Vector3(110, 0.5, -20),
        new THREE.Vector3(155, 2.8, 55),
        new THREE.Vector3(135, 5.0, 130),
        new THREE.Vector3(55, 3.5, 165),
        new THREE.Vector3(-25, 1.2, 125),
        new THREE.Vector3(-20, 0.4, 65),
      ];
    case 'candy_land':
      return [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(5, 2.0, -95),
        new THREE.Vector3(70, 5.0, -160),
        new THREE.Vector3(150, 3.2, -130),
        new THREE.Vector3(175, 1.2, -45),
        new THREE.Vector3(115, 3.5, 15),
        new THREE.Vector3(165, 5.8, 95),
        new THREE.Vector3(110, 3.0, 170),
        new THREE.Vector3(30, 1.0, 150),
        new THREE.Vector3(-35, 2.5, 100),
        new THREE.Vector3(-15, 0.5, 50),
      ];
    case 'beach_racing':
      return [
        new THREE.Vector3(0, 0.3, 0),
        new THREE.Vector3(-15, 0.6, -100),
        new THREE.Vector3(35, 2.4, -170),
        new THREE.Vector3(120, 1.8, -165),
        new THREE.Vector3(175, 0.6, -105),
        new THREE.Vector3(170, 0.5, -20),
        new THREE.Vector3(120, 1.5, 35),
        new THREE.Vector3(165, 2.8, 115),
        new THREE.Vector3(105, 1.2, 175),
        new THREE.Vector3(25, 0.6, 155),
        new THREE.Vector3(-18, 0.4, 85),
      ];
    case 'snow_mountain':
      return [
        new THREE.Vector3(0, 0.5, 0),
        new THREE.Vector3(10, 4.5, -95),
        new THREE.Vector3(65, 9.5, -165),
        new THREE.Vector3(145, 8.2, -150),
        new THREE.Vector3(185, 3.8, -80),
        new THREE.Vector3(130, 2.2, -15),
        new THREE.Vector3(175, 6.2, 65),
        new THREE.Vector3(140, 8.8, 145),
        new THREE.Vector3(55, 5.2, 175),
        new THREE.Vector3(-25, 2.4, 130),
        new THREE.Vector3(-18, 1.0, 60),
      ];
  }
}
