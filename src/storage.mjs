const name = "wellhouse-food-v2";

export function emptyHousehold() {
  return {
    version: 1,
    profiles: ["You", "Family 2", "Family 3", "Family 4"].map((name, index) => ({
      id: "profile-" + (index + 1), name
    })),
    foods: [],
    entries: []
  };
}

let opening;
function openDatabase() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("household").add(emptyHousehold(), "current");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Close other Wellhouse Food windows before opening the database."));
  }).catch((error) => { opening = undefined; throw error; });
  return opening;
}

export async function accessHousehold(update) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("household", update ? "readwrite" : "readonly");
    const store = transaction.objectStore("household");
    const request = store.get("current");
    let state;
    let failure;
    request.onsuccess = () => {
      try {
        state = request.result;
        if (state?.version !== 1 || state.profiles?.length !== 4 ||
            !Array.isArray(state.foods) || !Array.isArray(state.entries)) {
          throw new Error("The household database could not be opened safely.");
        }
        if (update) {
          update(state);
          store.put(state, "current");
        }
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(state);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The storage operation was interrupted."));
  });
}

async function accessCatalog(key, foods) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("household", foods ? "readwrite" : "readonly");
    const store = transaction.objectStore("household");
    const request = foods ? store.put(foods, key) : store.get(key);
    transaction.oncomplete = () => resolve(foods ?? request.result ?? []);
    transaction.onabort = () => reject(transaction.error ?? new Error("The food catalog could not be saved or read."));
  });
}


export const accessIndbCatalog = (foods) => accessCatalog("indb-catalog", foods);
export const accessUsdaCatalog = (foods) => accessCatalog("usda-sr-legacy-catalog", foods);
