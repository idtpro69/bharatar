import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  Model3DProvider,
  MonumentPresetId,
} from '../types/heritage';

/**
 * Strict 1-to-1 monument-to-unique-3D-model registry.
 * NEVER reuse or fall back to another monument's mesh.
 */
export const STRICT_UNIQUE_MODEL_OWNERS: Record<string, MonumentPresetId> = {
  'hampi-stone-chariot': 'hampi-chariot',
  'taj-mahal': 'taj-mahal',
  'sanchi-stupa': 'sanchi-stupa',
  'brihadeeswarar-temple': 'dravidian-temple',
  'raigad-fort': 'hill-fort',
};

export function getVerifiedUniquePreset(slug?: string): MonumentPresetId | null {
  if (!slug) return null;
  const preset = STRICT_UNIQUE_MODEL_OWNERS[slug];
  return preset && preset !== 'custom' ? preset : null;
}

export function isPresetStrictlyOwnedBy(
  slug: string | undefined,
  presetId: MonumentPresetId,
): boolean {
  if (!slug || presetId === 'custom') return false;
  return STRICT_UNIQUE_MODEL_OWNERS[slug] === presetId;
}

/**
 * Thoroughly disposes all Three.js geometries, materials, and texture maps
 * so switching between monuments or .glb assets never leaks GPU memory.
 */
const TEXTURE_MAP_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'bumpMap',
  'alphaMap',
  'envMap',
  'lightMap',
  'displacementMap',
] as const;

export function disposeMaterial(material: THREE.Material) {
  const rec = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_MAP_KEYS) {
    const tex = rec[key];
    if (tex && typeof tex === 'object' && 'isTexture' in tex && typeof (tex as THREE.Texture).dispose === 'function') {
      (tex as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

export function disposeThreeObject(root: THREE.Object3D) {
  const seenGeometries = new Set<THREE.BufferGeometry>();
  const seenMaterials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry && !seenGeometries.has(obj.geometry)) {
        seenGeometries.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !seenMaterials.has(mat)) {
          seenMaterials.add(mat);
          disposeMaterial(mat);
        }
      }
    }
  });
}

export function countObjectTriangles(root: THREE.Object3D): number {
  let triangles = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const geo = obj.geometry;
      if (geo.index) {
        triangles += Math.round(geo.index.count / 3);
      } else {
        const pos = geo.getAttribute('position');
        if (pos) triangles += Math.round(pos.count / 3);
      }
    }
  });
  return triangles;
}

/**
 * Checks whether a real photogrammetry / DCC export exists at `/models/{slug}.glb`.
 */
const probedGlbCache = new Map<string, string | null>();

export async function probeLocalVerifiedGlb(slug: string): Promise<string | null> {
  if (!slug || slug === 'custom') return null;
  if (probedGlbCache.has(slug)) return probedGlbCache.get(slug) ?? null;

  const candidateUrl = `/models/${encodeURIComponent(slug)}.glb`;
  try {
    const res = await fetch(candidateUrl, { method: 'HEAD' });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    // Vite SPA fallback returns text/html with 200 for missing paths; reject HTML!
    if (res.ok && !ct.includes('text/html')) {
      probedGlbCache.set(slug, candidateUrl);
      return candidateUrl;
    }
  } catch {
    // ignore probe failure
  }
  probedGlbCache.set(slug, null);
  return null;
}

const DRACO_DECODER_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

let sharedDracoLoader: DRACOLoader | null = null;
function getDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath(DRACO_DECODER_URL);
    sharedDracoLoader.preload();
  }
  return sharedDracoLoader;
}

export interface LoadedGlbResult {
  group: THREE.Group;
  triangles: number;
  size: THREE.Vector3;
}

/**
 * Loads a Draco-compressed or standard .glb / .gltf asset from a remote URL,
 * `/models/{slug}.glb`, or local `blob:` URL, auto-centering and auto-scaling
 * it cleanly for AR framing.
 */
export async function loadGlbModel(
  url: string,
  options?: {
    targetMaxSize?: number;
    name?: string;
    castShadows?: boolean;
    onProgress?: (pct: number) => void;
  },
): Promise<LoadedGlbResult> {
  const targetMaxSize = options?.targetMaxSize ?? 4.4;
  const loader = new GLTFLoader();
  loader.setDRACOLoader(getDracoLoader());

  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.load(
      url,
      (loaded) => resolve(loaded),
      (evt) => {
        if (options?.onProgress && evt.total > 0) {
          options.onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
        }
      },
      (err) => reject(err instanceof Error ? err : new Error('Failed to load .glb asset.')),
    );
  });

  const model = gltf.scene;
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const rawSize = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
  const normScale = targetMaxSize / maxDim;

  model.scale.setScalar(normScale);
  model.position.set(
    -center.x * normScale,
    -box.min.y * normScale,
    -center.z * normScale,
  );

  const wrapper = new THREE.Group();
  wrapper.name = options?.name || 'verified-glb';
  wrapper.add(model);

  const castShadows = options?.castShadows ?? true;
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadows;
      child.receiveShadow = castShadows;
      if (child.material instanceof THREE.MeshStandardMaterial) {
        child.material.envMapIntensity = Math.min(1.2, child.material.envMapIntensity || 1);
      }
    }
  });

  const finalSize = rawSize.clone().multiplyScalar(normScale);
  const triangles = countObjectTriangles(wrapper);

  return { group: wrapper, triangles, size: finalSize };
}

/* -------------------------------------------------------------------------- */
/* IndexedDB Cache for AI-Generated / Downloaded .GLB Blobs                   */
/* -------------------------------------------------------------------------- */

const IDB_NAME = 'bharatar_3d_models_v1';
const IDB_STORE = 'generated_glbs';

interface Cached3DRecord {
  slug: string;
  provider: string;
  modelUrl?: string;
  blob?: Blob;
  savedAt: number;
}

function openModelDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'slug' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCached3DModel(slug: string): Promise<{ url: string; isBlob: boolean } | null> {
  if (!slug || slug === 'custom') return null;
  const db = await openModelDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(slug);
      req.onsuccess = () => {
        const rec = req.result as Cached3DRecord | undefined;
        if (!rec) {
          resolve(null);
          return;
        }
        if (rec.blob instanceof Blob && rec.blob.size > 0) {
          resolve({ url: URL.createObjectURL(rec.blob), isBlob: true });
          return;
        }
        if (
          typeof rec.modelUrl === 'string' &&
          /^(https?:\/\/|\/api\/tripo\/model)/i.test(rec.modelUrl)
        ) {
          resolve({ url: rec.modelUrl, isBlob: false });
          return;
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function cacheGenerated3DModel(
  slug: string,
  provider: string,
  modelUrl: string,
): Promise<{ url: string; isBlob: boolean }> {
  let blob: Blob | undefined;
  try {
    const res = await fetch(modelUrl);
    if (res.ok) {
      const fetched = await res.blob();
      if (fetched.size > 0) blob = fetched;
    }
  } catch {
    // Store remote URL fallback if CORS blocks binary caching
  }

  const db = await openModelDb();
  if (db && slug && slug !== 'custom') {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const record: Cached3DRecord = {
          slug,
          provider,
          modelUrl,
          blob,
          savedAt: Date.now(),
        };
        tx.objectStore(IDB_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  if (blob) {
    return { url: URL.createObjectURL(blob), isBlob: true };
  }
  return { url: modelUrl, isBlob: false };
}

export async function clear3DModelCache(): Promise<void> {
  const db = await openModelDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Server-Side Image-to-3D API Adapter (Tripo3D OpenAPI v3 via Express proxy) */
/* -------------------------------------------------------------------------- */

export interface Start3DResult {
  taskId: string;
  provider: 'tripo';
}

export interface Poll3DResult {
  status: 'pending' | 'processing' | 'succeeded' | 'failed';
  progress: number;
  modelUrl?: string;
  error?: string;
}

export async function startImageTo3DGeneration(params: {
  imageBase64: string;
  provider: Model3DProvider;
  slug: string;
}): Promise<Start3DResult> {
  const isUrl = /^https?:\/\//i.test(params.imageBase64.trim());
  const res = await fetch('/api/tripo/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: isUrl ? undefined : params.imageBase64,
      imageUrl: isUrl ? params.imageBase64 : undefined,
      provider: params.provider,
      slug: params.slug,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    taskId?: string;
    provider?: 'tripo';
    error?: string;
    code?: string | number;
  };

  if (!res.ok || !payload.taskId) {
    throw new Error(
      payload.error ||
        (payload.code === 'KEY_UNAVAILABLE'
          ? 'TRIPO_API_KEY is not configured on the server. Add it in AI Studio Secrets or preview a local .glb file from Settings.'
          : `Tripo generation request failed (HTTP ${res.status}).`),
    );
  }

  return { taskId: payload.taskId, provider: 'tripo' };
}

export async function pollImageTo3DTask(params: {
  provider: 'tripo';
  taskId: string;
}): Promise<Poll3DResult> {
  const res = await fetch(`/api/tripo/tasks/${encodeURIComponent(params.taskId)}`);
  const payload = (await res.json().catch(() => ({}))) as Partial<Poll3DResult>;
  if (!res.ok) {
    return {
      status: 'failed',
      progress: 0,
      error: payload.error || `Failed to check Tripo task status (HTTP ${res.status}).`,
    };
  }
  return {
    status: payload.status || 'processing',
    progress: typeof payload.progress === 'number' ? Math.max(0, Math.min(100, payload.progress)) : 10,
    modelUrl: payload.modelUrl,
    error: payload.error,
  };
}
