import { Response } from 'express';

interface SseClient {
  id: string;
  res: Response;
}

class SseHub {
  private clients: Map<string, SseClient> = new Map();

  add(id: string, res: Response) {
    this.clients.set(id, { id, res });
    console.log(`[SSE] Client connected: ${id} (total: ${this.clients.size})`);
  }

  remove(id: string) {
    this.clients.delete(id);
    console.log(`[SSE] Client disconnected: ${id} (total: ${this.clients.size})`);
  }

  broadcast(event: string, data: unknown) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients.values()) {
      try {
        client.res.write(payload);
      } catch {
        this.clients.delete(client.id);
      }
    }
  }

  get size() {
    return this.clients.size;
  }
}

export const hub = new SseHub();
