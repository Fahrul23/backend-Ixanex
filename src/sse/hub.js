/**
 * SSE Hub — broadcast event ke semua client EventSource yang tersambung.
 * Setiap client menyimpan alias-nya supaya broadcast bisa diarahkan
 * hanya ke client yang mendengarkan alias yang sama.
 */

const clients = new Map();

export const hub = {
  /**
   * @param {string} id     - UUID unik client
   * @param {object} res    - Express response object
   * @param {string} alias  - Alias akun EA yang didengarkan client ini
   */
  add(id, res, alias = 'default') {
    clients.set(id, { id, res, alias });
    console.log(`[SSE] Client connected: ${id} alias=${alias} (total: ${clients.size})`);
  },

  remove(id) {
    clients.delete(id);
    console.log(`[SSE] Client disconnected: ${id} (total: ${clients.size})`);
  },

  /**
   * Broadcast ke semua client yang mendengarkan alias tertentu.
   * Kalau alias tidak disebut, broadcast ke semua.
   * @param {string}  event
   * @param {unknown} data
   * @param {string}  [alias] - Kalau diisi, hanya kirim ke client dengan alias ini
   */
  broadcast(event, data, alias) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients.values()) {
      // Filter: kalau alias diisi, skip client yang berbeda alias
      if (alias && client.alias !== alias && client.alias !== 'default') continue;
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
