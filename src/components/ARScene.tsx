import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { findMonumentByPreset } from '../data/indiaMonuments';
import {
  disposeThreeObject,
  isPresetStrictlyOwnedBy,
  loadGlbModel,
} from '../services/model3DPipeline';
import {
  applyARViewMode,
  buildMonumentModel,
} from '../three/monumentBuilders';
import { createContactShadowTexture } from '../three/proceduralTextures';
import type {
  ARViewMode,
  ArchitecturalPart,
  MonumentPresetId,
} from '../types/heritage';

export interface ActiveHotspot {
  id: string;
  index: number;
  title: string;
  description: string;
  position: [number, number, number];
}

export interface ARModelLoadedInfo {
  triangles: number;
  source: 'glb' | 'procedural';
}

interface ARSceneProps {
  slug: string;
  presetId: MonumentPresetId;
  glbModelUrl?: string;
  viewMode: ARViewMode;
  opacity: number;
  performanceMode: boolean;
  gyroEnabled: boolean;
  resetSignal: number;
  isDemoBackdrop: boolean;
  parts: ArchitecturalPart[];
  selectedHotspotId: string | null;
  onSelectHotspot: (hotspot: ActiveHotspot | null) => void;
  onFpsUpdate: (fps: number) => void;
  onModelInfo?: (info: ARModelLoadedInfo) => void;
  onGlbError?: (message: string) => void;
}

const DEFAULT_GLB_HOTSPOT_POSITIONS: [number, number, number][] = [
  [0, 3.2, 1.4],
  [1.6, 1.9, 1.2],
  [-1.6, 1.5, 1.1],
  [0, 0.7, 1.9],
];

function computeHotspots(
  slug: string,
  presetId: MonumentPresetId,
  parts: ArchitecturalPart[],
  usingExternalGlb: boolean,
): ActiveHotspot[] {
  if (!usingExternalGlb && isPresetStrictlyOwnedBy(slug, presetId)) {
    const entry = findMonumentByPreset(presetId);
    const defs = entry.arAssets.hotspots;
    if (defs.length > 0) {
      return defs.map((def, idx) => {
        const customPart = parts[idx];
        return {
          id: def.id,
          index: idx,
          title: customPart?.title || def.defaultTitle,
          description: customPart?.description || def.defaultDescription,
          position: def.position,
        };
      });
    }
  }

  return parts.slice(0, 4).map((part, idx) => ({
    id: `glb-hs-${idx}`,
    index: idx,
    title: part.title,
    description: part.description,
    position: DEFAULT_GLB_HOTSPOT_POSITIONS[idx] ?? [0, 2.0, 1.4],
  }));
}

const _projVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ARScene({
  slug,
  presetId,
  glbModelUrl,
  viewMode,
  opacity,
  performanceMode,
  gyroEnabled,
  resetSignal,
  isDemoBackdrop,
  parts,
  selectedHotspotId,
  onSelectHotspot,
  onFpsUpdate,
  onModelInfo,
  onGlbError,
}: ARSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hotspotElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const [contextLost, setContextLost] = useState(false);
  const [loadingGlb, setLoadingGlb] = useState(false);

  const hasValidGlbUrl = Boolean(
    glbModelUrl && /^(https?:|blob:|\/models\/|\/api\/tripo\/model)/i.test(glbModelUrl),
  );
  const hotspots = computeHotspots(slug, presetId, parts, hasValidGlbUrl);
  const hotspotsRef = useRef<ActiveHotspot[]>(hotspots);
  hotspotsRef.current = hotspots;

  const stateRef = useRef({
    slug,
    presetId,
    glbModelUrl,
    viewMode,
    opacity,
    performanceMode,
    gyroEnabled,
    isDemoBackdrop,
  });
  stateRef.current = {
    slug,
    presetId,
    glbModelUrl,
    viewMode,
    opacity,
    performanceMode,
    gyroEnabled,
    isDemoBackdrop,
  };

  const onFpsRef = useRef(onFpsUpdate);
  onFpsRef.current = onFpsUpdate;
  const onModelInfoRef = useRef(onModelInfo);
  onModelInfoRef.current = onModelInfo;
  const onGlbErrorRef = useRef(onGlbError);
  onGlbErrorRef.current = onGlbError;

  const transformRef = useRef({
    rotY: 0.42,
    rotX: 0.14,
    scale: 1,
    panX: 0,
    panY: 0,
    targetRotY: 0.42,
    targetRotX: 0.14,
    targetScale: 1,
    targetPanX: 0,
    targetPanY: 0,
    gyroOffsetX: 0,
    gyroOffsetY: 0,
  });

  const modelGroupRef = useRef<THREE.Group | null>(null);
  const rebuildModelRef = useRef<((mSlug: string, id: MonumentPresetId, glbUrl?: string) => void) | null>(null);
  const applyModeRef = useRef<(() => void) | null>(null);
  const updatePixelRatioRef = useRef<(() => void) | null>(null);
  const shadowPlaneRef = useRef<THREE.Mesh | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);

  useEffect(() => {
    const defScale = isPresetStrictlyOwnedBy(slug, presetId)
      ? findMonumentByPreset(presetId).arAssets.defaultScale
      : 0.95;
    const t = transformRef.current;
    t.targetRotY = presetId === 'sanchi-stupa' ? 0.35 : 0.42;
    t.targetRotX = 0.12;
    t.targetScale = defScale;
    t.targetPanX = 0;
    t.targetPanY = 0;
  }, [resetSignal, slug, presetId]);

  useEffect(() => {
    rebuildModelRef.current?.(slug, presetId, glbModelUrl);
  }, [slug, presetId, glbModelUrl]);

  useEffect(() => {
    applyModeRef.current?.();
  }, [viewMode, opacity, slug, presetId]);

  useEffect(() => {
    updatePixelRatioRef.current?.();
  }, [performanceMode]);

  useEffect(() => {
    if (!gyroEnabled) {
      transformRef.current.gyroOffsetX = 0;
      transformRef.current.gyroOffsetY = 0;
      return;
    }

    const handleOrientation = (e: DeviceOrientationEvent) => {
      const beta = typeof e.beta === 'number' ? THREE.MathUtils.clamp(e.beta - 45, -35, 35) : 0;
      const gamma = typeof e.gamma === 'number' ? THREE.MathUtils.clamp(e.gamma, -35, 35) : 0;
      transformRef.current.gyroOffsetX = THREE.MathUtils.degToRad(beta * 0.25);
      transformRef.current.gyroOffsetY = THREE.MathUtils.degToRad(gamma * 0.35);
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [gyroEnabled]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);

    const updatePixelRatio = () => {
      const perf = stateRef.current.performanceMode;
      const maxDpr = isSoftwareGl ? 1 : perf ? 1.15 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(maxDpr);
      renderer.shadowMap.enabled = !isSoftwareGl && !perf;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (keyLightRef.current) {
        keyLightRef.current.castShadow = !isSoftwareGl && !perf;
      }
      renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    };
    updatePixelRatioRef.current = updatePixelRatio;

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 3.2, 8.6);
    camera.lookAt(0, 1.9, 0);

    const hemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x6b5239, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe9c7, 2.2);
    keyLight.position.set(6.5, 9.5, 6.2);
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLightRef.current = keyLight;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa3c8ff, 0.85);
    rimLight.position.set(-6, 5, -7);
    scene.add(rimLight);

    updatePixelRatio();

    const anchorGroup = new THREE.Group();
    scene.add(anchorGroup);

    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 8.5), shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.02;
    shadowPlaneRef.current = shadowPlane;
    anchorGroup.add(shadowPlane);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    let loadTicket = 0;

    const clearCurrentModel = () => {
      if (modelGroupRef.current) {
        anchorGroup.remove(modelGroupRef.current);
        disposeThreeObject(modelGroupRef.current);
        modelGroupRef.current = null;
      }
    };

    const mountGroup = (built: THREE.Group, mSlug: string, id: MonumentPresetId, isGlb: boolean) => {
      clearCurrentModel();
      modelGroupRef.current = built;
      anchorGroup.add(built);

      if (!isGlb && isPresetStrictlyOwnedBy(mSlug, id)) {
        const entry = findMonumentByPreset(id);
        camera.position.set(0, entry.arAssets.targetY + 1.5, entry.arAssets.cameraDistance);
        camera.lookAt(0, entry.arAssets.targetY, 0);
        shadowPlane.visible = true;
      } else {
        camera.position.set(0, 3.0, 8.2);
        camera.lookAt(0, 1.9, 0);
        shadowPlane.visible = true;
      }

      applyARViewMode(built, stateRef.current.viewMode, stateRef.current.opacity);
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    };

    const loadMonument = (mSlug: string, id: MonumentPresetId, glbUrl?: string) => {
      loadTicket += 1;
      const myTicket = loadTicket;

      const isExternalGlb = Boolean(
        glbUrl && /^(https?:|blob:|\/models\/|\/api\/tripo\/model)/i.test(glbUrl),
      );

      if (isExternalGlb && glbUrl) {
        setLoadingGlb(true);
        void loadGlbModel(glbUrl, {
          targetMaxSize: 4.4,
          name: `glb-${mSlug}`,
          castShadows: !isSoftwareGl && !stateRef.current.performanceMode,
        })
          .then(({ group, triangles }) => {
            if (myTicket !== loadTicket) {
              disposeThreeObject(group);
              return;
            }
            mountGroup(group, mSlug, id, true);
            setLoadingGlb(false);
            onModelInfoRef.current?.({ triangles, source: 'glb' });
          })
          .catch((err) => {
            if (myTicket !== loadTicket) return;
            setLoadingGlb(false);
            // Strict rule: ONLY fall back to a procedural mesh if strictly 1-to-1 owned by this slug!
            if (isPresetStrictlyOwnedBy(mSlug, id)) {
              const built = buildMonumentModel(id, maxAnisotropy);
              mountGroup(built, mSlug, id, false);
            } else {
              clearCurrentModel();
              shadowPlane.visible = false;
              onGlbErrorRef.current?.(
                err instanceof Error ? err.message : 'Unable to load this .glb file.',
              );
            }
          });
        return;
      }

      // No external .glb URL — strictly verify 1-to-1 ownership before rendering ANY procedural mesh!
      setLoadingGlb(false);
      if (isPresetStrictlyOwnedBy(mSlug, id)) {
        const built = buildMonumentModel(id, maxAnisotropy);
        mountGroup(built, mSlug, id, false);
        let tri = 0;
        built.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry) {
            tri += obj.geometry.index
              ? Math.round(obj.geometry.index.count / 3)
              : Math.round((obj.geometry.getAttribute('position')?.count || 0) / 3);
          }
        });
        onModelInfoRef.current?.({ triangles: tri, source: 'procedural' });
      } else {
        // Strict rule: NEVER show a mismatched or fake placeholder mesh!
        clearCurrentModel();
        shadowPlane.visible = false;
      }
    };

    rebuildModelRef.current = loadMonument;
    applyModeRef.current = () => {
      if (modelGroupRef.current) {
        applyARViewMode(
          modelGroupRef.current,
          stateRef.current.viewMode,
          stateRef.current.opacity,
        );
      }
      if (shadowPlaneRef.current && shadowPlaneRef.current.material instanceof THREE.MeshBasicMaterial) {
        shadowPlaneRef.current.material.opacity = stateRef.current.opacity * 0.55;
      }
    };

    loadMonument(stateRef.current.slug, stateRef.current.presetId, stateRef.current.glbModelUrl);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const activePointers = new Map<number, { x: number; y: number }>();
    let prevPinchDist = 0;
    let prevMidX = 0;
    let prevMidY = 0;

    const onPointerDown = (e: PointerEvent) => {
      renderer.domElement.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        prevMidX = (pts[0].x + pts[1].x) * 0.5;
        prevMidY = (pts[0].y + pts[1].y) * 0.5;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = activePointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      const t = transformRef.current;
      if (activePointers.size === 1) {
        if (e.shiftKey) {
          t.targetPanX = THREE.MathUtils.clamp(t.targetPanX + dx * 0.008, -3.5, 3.5);
          t.targetPanY = THREE.MathUtils.clamp(t.targetPanY - dy * 0.008, -2.5, 2.5);
        } else {
          t.targetRotY += dx * 0.0085;
          t.targetRotX = THREE.MathUtils.clamp(t.targetRotX + dy * 0.0055, -0.35, 0.72);
        }
      } else if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;

        if (prevPinchDist > 8) {
          const factor = dist / prevPinchDist;
          t.targetScale = THREE.MathUtils.clamp(t.targetScale * factor, 0.38, 2.4);
        }
        t.targetPanX = THREE.MathUtils.clamp(t.targetPanX + (midX - prevMidX) * 0.008, -3.5, 3.5);
        t.targetPanY = THREE.MathUtils.clamp(t.targetPanY - (midY - prevMidY) * 0.008, -2.5, 2.5);
        prevPinchDist = dist;
        prevMidX = midX;
        prevMidY = midY;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) prevPinchDist = 0;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const t = transformRef.current;
      const factor = e.deltaY > 0 ? 0.92 : 1.08;
      t.targetScale = THREE.MathUtils.clamp(t.targetScale * factor, 0.38, 2.4);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let fpsFrames = 0;
    let fpsTimer = lastTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateHotspotPositions() {
      const w = container?.clientWidth || 1;
      const h = container?.clientHeight || 1;
      if (!modelGroupRef.current) return;
      anchorGroup.updateMatrixWorld(true);

      for (const hs of hotspotsRef.current) {
        const el = hotspotElsRef.current[hs.id];
        if (!el) continue;
        _projVec.set(hs.position[0], hs.position[1], hs.position[2]);
        _projVec.applyMatrix4(anchorGroup.matrixWorld);
        _projVec.project(camera);

        const visible = _projVec.z >= -1 && _projVec.z <= 1;
        if (!visible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const t = transformRef.current;
      if (activePointers.size === 0 && !stateRef.current.gyroEnabled && stateRef.current.isDemoBackdrop) {
        t.targetRotY += dt * 0.14;
      }

      t.rotY = THREE.MathUtils.damp(t.rotY, t.targetRotY + t.gyroOffsetY, 8, dt);
      t.rotX = THREE.MathUtils.damp(t.rotX, t.targetRotX + t.gyroOffsetX, 8, dt);
      t.scale = THREE.MathUtils.damp(t.scale, t.targetScale, 9, dt);
      t.panX = THREE.MathUtils.damp(t.panX, t.targetPanX, 10, dt);
      t.panY = THREE.MathUtils.damp(t.panY, t.targetPanY, 10, dt);

      anchorGroup.rotation.set(t.rotX, t.rotY, 0);
      anchorGroup.scale.setScalar(t.scale);
      anchorGroup.position.set(t.panX, t.panY, 0);

      renderer.render(scene, camera);
      updateHotspotPositions();

      fpsFrames += 1;
      if (now - fpsTimer >= 700) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsTimer));
        onFpsRef.current(Math.min(60, Math.max(1, fps)));
        fpsFrames = 0;
        fpsTimer = now;
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      loadTicket += 1;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      clearCurrentModel();
      shadowPlane.geometry.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950/90 px-6 text-center text-sm text-[#F5EFE6]">
        WebGL display context was interrupted. Return to the scanner and reopen this monument to restore the 3D view.
      </div>
    );
  }

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      <div ref={mountRef} className="h-full w-full" />
      {loadingGlb && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center">
          <div className="rounded-xl border border-[#D4A373]/40 bg-[#0B0F14]/88 px-3.5 py-1.5 text-xs font-medium text-[#E6BE94]">
            Loading HD 3D asset (.glb)...
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {hotspots.map((hs) => {
          const isActive = selectedHotspotId === hs.id;
          return (
            <button
              key={hs.id}
              ref={(el) => {
                hotspotElsRef.current[hs.id] = el;
              }}
              type="button"
              onClick={() => onSelectHotspot(isActive ? null : hs)}
              className={`absolute left-0 top-0 flex h-9 min-w-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4A373] ${
                isActive
                  ? 'border-[#F5EFE6] bg-[#D4A373] text-[#0B0F14]'
                  : 'border-[#D4A373]/80 bg-[#0F172A]/85 text-[#F5EFE6] hover:bg-[#1E293B]'
              }`}
              style={{ opacity: 0, willChange: 'transform' }}
              aria-label={`Inspect ${hs.title}`}
            >
              <span className="font-mono text-[11px] tabular-nums">{hs.index + 1}</span>
              <span className="hidden sm:inline">{hs.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
