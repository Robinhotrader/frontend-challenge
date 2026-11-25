import { CATALOG_SEED_VERSION, createSeedDatabase } from "@/mocks/seed"
import type { MockDatabase } from "@/lib/types"

const databaseName = "kurio-marketplace-mocks"
const storeName = "app-state"
let memoryState: MockDatabase | undefined
let openRequest: Promise<IDBDatabase> | undefined
let writeQueue: Promise<unknown> = Promise.resolve()

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"))
  if (!openRequest) {
    openRequest = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(storeName)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error("Could not open mock database"))
    })
  }
  return openRequest
}

async function readPersisted(): Promise<MockDatabase | undefined> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).get("state")
    request.onsuccess = () => resolve(request.result as MockDatabase | undefined)
    request.onerror = () => reject(request.error ?? new Error("Could not read mock database"))
  })
}

async function persist(state: MockDatabase): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite")
    transaction.objectStore(storeName).put(state, "state")
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save mock database"))
  })
}

export async function readMockDatabase(): Promise<MockDatabase> {
  if (memoryState) return structuredClone(memoryState)
  try {
    const persisted = await readPersisted()
    if (!persisted) {
      memoryState = await createSeedDatabase()
      try {
        await persist(memoryState)
      } catch {
        // Keep the in-memory seed available when persistence is disabled.
      }
    } else if (persisted.catalogSeedVersion !== CATALOG_SEED_VERSION) {
      const currentSeed = await createSeedDatabase()
      memoryState = { ...persisted, nfts: currentSeed.nfts, catalogSeedVersion: currentSeed.catalogSeedVersion }
      try {
        await persist(memoryState)
      } catch {
        // Keep the migrated catalog in memory when persistence is disabled.
      }
    } else {
      memoryState = persisted
    }
  } catch {
    if (!memoryState) memoryState = await createSeedDatabase()
  }
  return structuredClone(memoryState)
}

export async function updateMockDatabase(
  update: (current: MockDatabase) => MockDatabase,
): Promise<MockDatabase> {
  const operation = writeQueue.then(async () => {
    const current = await readMockDatabase()
    const next = update(current)
    memoryState = next
    try {
      await persist(next)
    } catch {
      // The in-memory mock still works in browsers that disable IndexedDB.
    }
    return structuredClone(next)
  })
  writeQueue = operation.catch(() => undefined)
  return operation
}

export async function resetMockDatabase(): Promise<void> {
  const seed = await createSeedDatabase()
  memoryState = seed
  try {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, "readwrite")
      transaction.objectStore(storeName).put(seed, "state")
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not reset mock database"))
    })
  } catch {
    // A reset also works for the in-memory mock used by Node tests.
  }
}
