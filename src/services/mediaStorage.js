/**
 * Service local de gestion des médias (100 % navigateur, sans back-end) :
 * - Photos produit : compression Canvas vers DataURL pour stockage léger dans localStorage
 * - Modèles 3D (.glb / .gltf) : stockage binaire dans IndexedDB sous URI "idb-model://..."
 *   afin de ne pas saturer le quota de 5 Mo de localStorage
 * - Téléchargement local sur le PC (photos et modèles 3D)
 */

const DB_NAME = 'rosee_media_db';
const STORE_NAME = 'models_3d';
const DB_VERSION = 1;

/**
 * Ouvre ou initialise la base IndexedDB dédiée aux modèles 3D personnalisés.
 */
function openMediaDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Redimensionne et compresse une image sélectionnée depuis le PC
 * pour la sauvegarder facilement dans localStorage.
 */
export function fileToOptimizedDataUrl(file, maxWidth = 900, quality = 0.85) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Le fichier sélectionné doit être une image (JPG, PNG, WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image non reconnu.'));
      img.onload = () => {
        try {
          const ratio = Math.min(1, maxWidth / (img.width || maxWidth));
          const targetW = Math.max(1, Math.round(img.width * ratio));
          const targetH = Math.max(1, Math.round(img.height * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, targetW, targetH);

          // Conserve PNG si transparence probable, sinon JPEG haute qualité léger
          const outputMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(outputMime, quality);
          resolve(dataUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Enregistre un fichier modèle 3D (.glb / .gltf) dans IndexedDB
 * et retourne une URI interne "idb-model://...".
 */
export async function saveModel3dFile(file) {
  if (!file) throw new Error('Aucun fichier 3D fourni.');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext !== 'glb' && ext !== 'gltf') {
    throw new Error('Format 3D supporté : .glb ou .gltf');
  }

  const id = `model-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const db = await openMediaDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({
      id,
      name: file.name,
      size: file.size,
      type: file.type || 'model/gltf-binary',
      blob: file,
      createdAt: Date.now(),
    });
    tx.oncomplete = () => resolve(`idb-model://${id}`);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Récupère les métadonnées et le Blob d'un modèle 3D stocké dans IndexedDB.
 */
export async function getModel3dRecord(uri) {
  if (!uri || !uri.startsWith('idb-model://')) return null;
  const id = uri.replace('idb-model://', '');
  try {
    const db = await openMediaDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Télécharge une image (DataURL ou URL) ou un modèle 3D sur le PC de l'utilisateur.
 */
export async function downloadMediaAsset(sourceUrl, filename = 'rosee-media') {
  if (!sourceUrl) return false;
  try {
    let href = sourceUrl;
    let shouldRevoke = false;

    if (sourceUrl.startsWith('idb-model://')) {
      const record = await getModel3dRecord(sourceUrl);
      if (!record?.blob) return false;
      href = URL.createObjectURL(record.blob);
      shouldRevoke = true;
    }

    const link = document.createElement('a');
    link.href = href;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (shouldRevoke) {
      setTimeout(() => URL.revokeObjectURL(href), 1500);
    }
    return true;
  } catch (error) {
    console.error('Erreur lors du téléchargement du média:', error);
    return false;
  }
}
