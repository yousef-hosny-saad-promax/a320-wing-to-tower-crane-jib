import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CameraPreset, StructureMode } from '../types';

export class CameraController {
  public controls: OrbitControls;
  private targetPos = new THREE.Vector3();
  private targetLook = new THREE.Vector3();
  private transitioning = false;

  constructor(
    public camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    private isSoftwareGl: boolean,
    private onRequestRender: () => void,
  ) {
    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = !isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 120;
    this.controls.maxPolarAngle = Math.PI; // Allow full 360-degree underside inspection!
    this.controls.minPolarAngle = 0;

    this.controls.addEventListener('change', () => {
      this.onRequestRender();
    });
    this.controls.addEventListener('start', () => {
      // Never fight manual user drags
      this.transitioning = false;
    });

    this.setPreset('iso', 'wing', true);
  }

  setPreset(preset: CameraPreset, mode: StructureMode, immediate = false) {
    const center =
      mode === 'crane'
        ? new THREE.Vector3(12, -1.5, 0)
        : mode === 'beam'
          ? new THREE.Vector3(7.75, 0, 0)
          : new THREE.Vector3(7.4, 0.5, 1.5);

    const dist = mode === 'crane' ? 42 : mode === 'beam' ? 22 : 22;

    switch (preset) {
      case 'top':
        this.targetPos.set(center.x, center.y + dist * 1.15, center.z + 0.01);
        break;
      case 'side':
        this.targetPos.set(center.x, center.y + 1.5, center.z + dist * 1.1);
        break;
      case 'front':
        this.targetPos.set(center.x + dist * 1.1, center.y + 2.5, center.z);
        break;
      case 'under':
        this.targetPos.set(center.x + dist * 0.25, center.y - dist * 0.72, center.z + dist * 0.65);
        break;
      case 'fit':
      case 'reset':
      case 'iso':
      default:
        if (mode === 'crane') {
          this.targetLook.set(11.5, -2.5, 0);
          this.targetPos.set(22, 16, 56);
        } else if (mode === 'beam') {
          this.targetLook.set(7.75, 0, 0);
          this.targetPos.set(16, 9, 22);
        } else {
          this.targetLook.set(6.8, 0.5, 1.2);
          this.targetPos.set(16.5, 10.5, 22.5);
        }
        break;
    }

    if (preset !== 'iso' && preset !== 'fit' && preset !== 'reset') {
      this.targetLook.copy(center);
    }

    if (immediate || this.isSoftwareGl) {
      this.camera.position.copy(this.targetPos);
      this.controls.target.copy(this.targetLook);
      this.controls.update();
      this.transitioning = false;
      this.onRequestRender();
    } else {
      this.transitioning = true;
      this.onRequestRender();
    }
  }

  /** Returns true while still interpolating smoothly */
  update(delta: number): boolean {
    if (!this.transitioning) {
      this.controls.update();
      return false;
    }
    const lambda = 7.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetPos.x, lambda, delta);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetPos.y, lambda, delta);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetPos.z, lambda, delta);

    this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.targetLook.x, lambda, delta);
    this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.targetLook.y, lambda, delta);
    this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.targetLook.z, lambda, delta);

    this.controls.update();

    const done =
      this.camera.position.distanceTo(this.targetPos) < 0.05 &&
      this.controls.target.distanceTo(this.targetLook) < 0.05;
    if (done) {
      this.transitioning = false;
    }
    return this.transitioning;
  }

  dispose() {
    this.controls.dispose();
  }
}
