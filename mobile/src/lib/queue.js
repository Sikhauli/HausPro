import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'haus.queue.v1';

async function read() {
  return JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
}
async function write(items) {
  await AsyncStorage.setItem(KEY, JSON.stringify(items));
}

export const queue = {
  async add(item) {
    const items = await read();
    items.push({...item, id: item.id || `${Date.now()}-${Math.random()}`, attempts: 0, createdAt: new Date().toISOString()});
    await write(items);
    return items.at(-1);
  },
  list: read,
  async remove(id) {
    await write((await read()).filter(x => x.id !== id));
  },
  async clear() {
    await write([]);
  }
};
