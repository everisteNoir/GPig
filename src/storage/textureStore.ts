// The uploaded coat image is too large for LocalStorage, so it lives in IndexedDB.
const STORE = 'textures';
const KEY = 'coat';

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

export const saveImage = (image: Blob) => withStore('readwrite', (store) => store.put(image, KEY));
export const loadImage = () => withStore<Blob | undefined>('readonly', (store) => store.get(KEY));
export const deleteImage = () => withStore('readwrite', (store) => store.delete(KEY));
