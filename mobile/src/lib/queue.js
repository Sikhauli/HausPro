import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'haus.queue.v1';

async function read() {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // Corrupt local queue data must not crash app startup or be treated as actions.
    return [];
  }
}

async function write(items) {
  await AsyncStorage.setItem(KEY, JSON.stringify(items));
}

export const queue = {
  async add(item) {
    if (!item || typeof item.scope !== 'string' || !item.payload || typeof item.payload !== 'object') {
      throw new TypeError('A queued action requires a scope and payload.');
    }

    const items = await read();
    const stableKey = item.payload.clientGeneratedUuid;
    const existing = stableKey
      ? items.find((queued) =>
          queued.scope === item.scope &&
          queued.ownerId === item.ownerId &&
          queued.payload?.clientGeneratedUuid === stableKey
        )
      : null;

    if (existing) return existing;

    const next = {
      ...item,
      id: item.id || stableKey || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      attempts: 0,
      status: 'pending',
      lastError: null,
      createdAt: new Date().toISOString(),
    };
    items.push(next);
    await write(items);
    return next;
  },

  list: read,

  async update(id, patch) {
    const items = await read();
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return null;
    items[index] = { ...items[index], ...patch };
    await write(items);
    return items[index];
  },

  async remove(id) {
    await write((await read()).filter((item) => item.id !== id));
  },

  async clear() {
    await write([]);
  },

  async clearForOwner(ownerId) {
    if (!ownerId) throw new Error('An authenticated account is required to clear queued actions.');
    await write((await read()).filter((item) => item.ownerId !== ownerId));
  },
};
