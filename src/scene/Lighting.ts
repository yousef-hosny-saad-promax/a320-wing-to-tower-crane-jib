import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function setupStudioLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): { dispose: () => void } {
  // Subtle dark slate engineering workstation background & matching fog
  const bgColor = new THREE.Color(0x0b1017);
  scene.background = bgColor;
  scene.fog = new THREE.FogExp2(0x0b1017, 0.0085);

  // Studio environment reflections via RoomEnvironment + PMREMGenerator
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  // Warm key directional light
  const keyLight = new THREE.DirectionalLight(0xfff3e0, 2.2);
  keyLight.position.set(18, 28, 22);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 90;
    const d = 28;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  // Cool hemisphere fill
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.95);
  scene.add(hemiLight);

  // Subtle rim light behind the wing / jib to sharpen silhouette
  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
  rimLight.position.set(-22, 10, -24);
  scene.add(rimLight);

  // Subtle under-wing fill so underside loads and engine pylon read crisply
  const underLight = new THREE.DirectionalLight(0x64748b, 0.55);
  underLight.position.set(10, -18, 12);
  scene.add(underLight);

  // Engineering ground grid well below the model
  const grid = new THREE.GridHelper(120, 48, 0x253244, 0x151e29);
  grid.position.y = -17.1;
  scene.add(grid);

  return {
    dispose: () => {
      scene.environment = null;
      envTex.dispose();
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) {
        grid.material.forEach((m) => m.dispose());
      } else {
        grid.material.dispose();
      }
    },
  };
}
