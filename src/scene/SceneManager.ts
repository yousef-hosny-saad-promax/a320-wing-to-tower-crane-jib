import * as THREE from 'three';
import {
  BeamAnalysisResult,
  CameraPreset,
  CraneParams,
  DisplayOptions,
  ForceVector,
  StructureMode,
  WingParams,
} from '../types';
import { buildA320Wing, setWingTipConfig, WingMeshRefs } from '../geometry/A320Wing';
import { buildCantileverBeam, BeamMeshRefs } from '../geometry/CantileverBeam';
import { buildTowerCrane, setCraneJibGeometry, TowerCraneRefs } from '../geometry/TowerCrane';
import { setupStudioLighting } from './Lighting';
import { CameraController } from './CameraController';
import { VectorRenderer } from '../visualization/VectorRenderer';
import { applyBeamDeformation, applyCraneDeformation, applyWingDeformation } from '../visualization/DeformationRenderer';
import { applyBeamHeatmap, applyCraneHeatmap, applyWingHeatmap } from '../visualization/HeatmapRenderer';

export interface SceneCallbacks {
  onSelectVector: (vector: ForceVector | null) => void;
  onHoverVector: (vector: ForceVector | null, screenX: number, screenY: number) => void;
  onActiveArrowCountChange: (count: number) => void;
  onWebGLContextLost?: () => void;
}

export interface SceneStateSnapshot {
  mode: StructureMode;
  wingParams: WingParams;
  craneParams: CraneParams;
  display: DisplayOptions;
  analysis: BeamAnalysisResult;
  vectors: ForceVector[];
  selectedVectorId: number | null;
}

/**
 * Orchestrates the Three.js scene lifecycle, software-WebGL guard,
 * on-demand coalesced rendering, Wing->Beam->Crane transformation,
 * instanced arrow raycasting, and clean disposal.
 */
export class SceneManager {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraCtrl: CameraController;
  private lightingDispose: () => void;
  private vectorRenderer: VectorRenderer;

  private wingRefs: WingMeshRefs;
  private beamRefs: BeamMeshRefs;
  private craneRefs: TowerCraneRefs;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private lastPointerRaycast = 0;

  private isSoftwareGl: boolean;
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;

  private latestState: SceneStateSnapshot | null = null;
  private currentMode: StructureMode = 'wing';
  private transitionProgress = 1; // 0 -> 1 cross-scale transition
  private animPhase = 1;
  private lastTickTime = performance.now();
  private resizeObserver: ResizeObserver;

  private onContextLostHandler: (e: Event) => void;
  private onPointerMoveHandler: (e: PointerEvent) => void;
  private onPointerDownHandler: (e: PointerEvent) => void;
  private onPointerUpHandler: (e: PointerEvent) => void;
  private downPos = { x: 0, y: 0 };

  constructor(
    private container: HTMLElement,
    private callbacks: SceneCallbacks,
  ) {
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.scene = new THREE.Scene();

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 260);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    this.lightingDispose = setupStudioLighting(this.scene, this.renderer, this.isSoftwareGl).dispose;

    this.cameraCtrl = new CameraController(
      this.camera,
      this.renderer.domElement,
      this.isSoftwareGl,
      () => this.requestRender(),
    );

    // Build all three composite models once and toggle visibility smoothly
    this.wingRefs = buildA320Wing(15.5);
    this.beamRefs = buildCantileverBeam(15.5);
    this.craneRefs = buildTowerCrane(32, 11);

    this.beamRefs.group.visible = false;
    this.craneRefs.group.visible = false;

    this.scene.add(this.wingRefs.group, this.beamRefs.group, this.craneRefs.group);

    this.vectorRenderer = new VectorRenderer();
    this.scene.add(this.vectorRenderer.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.onContextLostHandler = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostHandler);

    this.onPointerMoveHandler = (e: PointerEvent) => this.handlePointerMove(e);
    this.onPointerDownHandler = (e: PointerEvent) => {
      this.downPos.x = e.clientX;
      this.downPos.y = e.clientY;
    };
    this.onPointerUpHandler = (e: PointerEvent) => this.handlePointerUp(e);

    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveHandler);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownHandler);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpHandler);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private updatePointerNDC(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastVector(e: PointerEvent): ForceVector | null {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([this.vectorRenderer.headMesh, this.vectorRenderer.shaftMesh], false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      return this.vectorRenderer.getVectorFromInstance(hits[0].instanceId);
    }
    return null;
  }

  private handlePointerMove(e: PointerEvent) {
    const now = performance.now();
    if (now - this.lastPointerRaycast < 60) return;
    this.lastPointerRaycast = now;

    const hit = this.raycastVector(e);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    this.callbacks.onHoverVector(hit, e.clientX, e.clientY);
  }

  private handlePointerUp(e: PointerEvent) {
    const dx = e.clientX - this.downPos.x;
    const dy = e.clientY - this.downPos.y;
    if (Math.hypot(dx, dy) > 6) return; // Ignore orbit drags

    const hit = this.raycastVector(e);
    if (hit) {
      this.callbacks.onSelectVector(hit);
      this.requestRender();
    }
  }

  public setCameraPreset(preset: CameraPreset) {
    this.cameraCtrl.setPreset(preset, this.currentMode, false);
  }

  public updateState(snapshot: SceneStateSnapshot) {
    const modeChanged = snapshot.mode !== this.currentMode;
    this.latestState = snapshot;

    if (modeChanged) {
      this.currentMode = snapshot.mode;
      this.transitionProgress = this.isSoftwareGl ? 1 : 0;
      this.cameraCtrl.setPreset('iso', snapshot.mode, this.isSoftwareGl);
    }

    this.applySceneData();
    this.requestRender();
  }

  private applySceneData() {
    const st = this.latestState;
    if (!st) return;

    const { mode, wingParams, craneParams, display, analysis, vectors, selectedVectorId } = st;

    // Visibility of structures
    this.wingRefs.group.visible = mode === 'wing';
    this.beamRefs.group.visible = mode === 'beam';
    this.craneRefs.group.visible = mode === 'crane';

    const transparent = display.transparentMode || display.showCutaway;

    if (mode === 'wing') {
      setWingTipConfig(this.wingRefs, wingParams.tipConfig);
      this.wingRefs.engineGroup.visible = wingParams.showEngine;
      this.wingRefs.fuelGroup.visible = wingParams.showFuelTanks && wingParams.fuelFillRatio > 0;
      this.wingRefs.internalsGroup.visible = transparent;
      this.wingRefs.referenceGroup.visible = display.showReferenceAxes;
      this.wingRefs.ghostSkinMesh.visible = display.showUndeformedGhost;
      this.wingRefs.failureGroup.visible = display.showFailureMode;

      this.wingRefs.skinMat.transparent = transparent;
      this.wingRefs.skinMat.opacity = display.showCutaway ? 0.24 : transparent ? 0.34 : 1.0;
      this.wingRefs.skinMat.depthWrite = !transparent;

      const animDeflMult =
        display.animationMode === 'deformation_cycle'
          ? 0.4 + 0.6 * Math.sin(this.animPhase * Math.PI)
          : 1.0;

      applyWingDeformation(
        this.wingRefs,
        analysis,
        display.deformationScale * animDeflMult,
        wingParams.engineStationM,
      );
      applyWingHeatmap(this.wingRefs, analysis, display.showHeatmap, display.showStressColors);
    } else if (mode === 'beam') {
      const animDeflMult =
        display.animationMode === 'deformation_cycle'
          ? 0.4 + 0.6 * Math.sin(this.animPhase * Math.PI)
          : 1.0;
      applyBeamDeformation(this.beamRefs, analysis, display.deformationScale * animDeflMult);
      applyBeamHeatmap(this.beamRefs, analysis, display.showHeatmap, display.showStressColors);
    } else if (mode === 'crane') {
      setCraneJibGeometry(this.craneRefs, craneParams.jibGeometry);
      this.craneRefs.referenceGroup.visible = display.showReferenceAxes;
      this.craneRefs.failureGroup.visible = display.showFailureMode;
      this.craneRefs.boxJibMat.transparent = transparent;
      this.craneRefs.boxJibMat.opacity = transparent ? 0.42 : 1.0;
      this.craneRefs.boxJibMat.depthWrite = !transparent;

      const animDeflMult =
        display.animationMode === 'deformation_cycle'
          ? 0.4 + 0.6 * Math.sin(this.animPhase * Math.PI)
          : 1.0;

      applyCraneDeformation(
        this.craneRefs,
        analysis,
        display.deformationScale * animDeflMult,
        craneParams.trolleyPositionM,
      );
      applyCraneHeatmap(this.craneRefs, analysis, display.showHeatmap, display.showStressColors);
    }

    this.vectorRenderer.setSelection(null, selectedVectorId);
    const activeCount = this.vectorRenderer.update(
      vectors,
      analysis,
      display,
      display.animationMode === 'none' ? 1 : this.animPhase,
      mode === 'crane',
    );
    this.callbacks.onActiveArrowCountChange(activeCount);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender() {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;

    this.frameId = window.requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      const now = performance.now();
      const dt = Math.min(0.1, (now - this.lastTickTime) / 1000);
      this.lastTickTime = now;

      let needsMore = false;

      // Update smooth camera preset transitions
      if (this.cameraCtrl.update(dt)) {
        needsMore = true;
      }

      // Scale pop transition on mode switch
      if (this.transitionProgress < 1) {
        this.transitionProgress = Math.min(1, this.transitionProgress + dt * 3.8);
        const s = 0.88 + 0.12 * this.transitionProgress;
        this.wingRefs.group.scale.setScalar(this.currentMode === 'wing' ? s : 1);
        this.beamRefs.group.scale.setScalar(this.currentMode === 'beam' ? s : 1);
        this.craneRefs.group.scale.setScalar(this.currentMode === 'crane' ? s : 1);
        if (this.transitionProgress < 1) needsMore = true;
      }

      // Progressive vector / deformation animation loop
      if (
        this.latestState &&
        this.latestState.display.animationPlaying &&
        this.latestState.display.animationMode !== 'none'
      ) {
        this.animPhase = (this.animPhase + dt * 0.28 * this.latestState.display.animationSpeed) % 1;
        this.applySceneData();
        needsMore = true;
      }

      this.renderer.render(this.scene, this.camera);

      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty || needsMore) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostHandler);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMoveHandler);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownHandler);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpHandler);

    this.cameraCtrl.dispose();
    this.lightingDispose();
    this.vectorRenderer.dispose();
    this.wingRefs.disposables.forEach((d) => d.dispose());
    this.beamRefs.disposables.forEach((d) => d.dispose());
    this.craneRefs.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
