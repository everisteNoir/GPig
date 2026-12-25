import type { BreedName } from '../character/breeds';

// The uploaded coat images are too large for LocalStorage, so they live in IndexedDB.
const STORE = 'textures';
const keyOf = (name: BreedName) => (name === 'u' ? 'coat' : `coat.${name}`);

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('cavia', 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

export const saveImage = (name: BreedName, image: Blob) => withStore('readwrite', (store) => store.put(image, keyOf(name)));
export const loadImage = (name: BreedName) => withStore<Blob | undefined>('readonly', (store) => store.get(keyOf(name)));
export const deleteImage = (name: BreedName) => withStore('readwrite', (store) => store.delete(keyOf(name)));
