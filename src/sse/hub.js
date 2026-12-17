/**
 * SSE Hub — broadcast event ke semua client EventSource yang tersambung.
 */

const clients = new Map();

export const hub = {
  add(id, res) {
    clients.set(id, { id, res });
    console.log(`[SSE] Client connected: ${id} (total: ${clients.size})`);
  },

  remove(id) {
    clients.delete(id);
    console.log(`[SSE] Client disconnected: ${id} (total: ${clients.size})`);
  },

  broadcast(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients.values()) {
      try {
        client.res.write(payload);
      } catch {
        clients.delete(client.id);
      }
    }
  },

  get size() {
    return clients.size;
  },
};
