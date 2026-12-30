/**
 * Bus de sincronización en tiempo real entre pestañas/ventanas.
 * Usa BroadcastChannel con respaldo automático en localStorage + evento storage.
 */

export const SYNC_CHANNEL_NAME = 'la-rueda-familia-2027-sync';
export const STATE_SNAPSHOT_KEY = 'rueda2027_state_snapshot_v1';
export const SYNC_EVENT_KEY = 'rueda2027_sync_event_v1';

function createUniqueId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export class SyncBus {
  constructor(role = 'host') {
    this.role = role;
    this.senderId = `${role}-${createUniqueId()}`;
    this.channel = null;
    this.listeners = new Set();
    this.seenIds = new Set();
    this.seenQueue = [];

    this._onChannelMessage = this._onChannelMessage.bind(this);
    this._onStorageEvent = this._onStorageEvent.bind(this);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        this.channel.addEventListener('message', this._onChannelMessage);
      } catch (err) {
        console.warn('BroadcastChannel no disponible, usando respaldo localStorage:', err);
        this.channel = null;
      }
    }

    window.addEventListener('storage', this._onStorageEvent);
  }

  _rememberId(id) {
    if (!id) return false;
    if (this.seenIds.has(id)) return true;
    this.seenIds.add(id);
    this.seenQueue.push(id);
    if (this.seenQueue.length > 150) {
      const oldest = this.seenQueue.shift();
      this.seenIds.delete(oldest);
    }
    return false;
  }

  _dispatchIncoming(envelope) {
    if (!envelope || typeof envelope !== 'object') return;
    if (envelope.senderId === this.senderId) return;
    if (this._rememberId(envelope.id)) return;

    this.listeners.forEach((handler) => {
      try {
        handler(envelope);
      } catch (err) {
        console.error('Error procesando mensaje sincronizado:', err);
      }
    });
  }

  _onChannelMessage(event) {
    this._dispatchIncoming(event.data);
  }

  _onStorageEvent(event) {
    if (event.key !== SYNC_EVENT_KEY || !event.newValue) return;
    try {
      const envelope = JSON.parse(event.newValue);
      this._dispatchIncoming(envelope);
    } catch {
      // Ignorar valores malformados
    }
  }

  subscribe(handler) {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  send(type, payload = {}) {
    const envelope = {
      id: createUniqueId(),
      senderId: this.senderId,
      role: this.role,
      type,
      payload,
      ts: Date.now(),
    };

    this._rememberId(envelope.id);

    if (this.channel) {
      try {
        this.channel.postMessage(envelope);
      } catch (err) {
        console.warn('Error enviando por BroadcastChannel:', err);
      }
    }

    // Respaldo persistente por localStorage para navegadores/ventanas que dependan del evento storage
    try {
      localStorage.setItem(SYNC_EVENT_KEY, JSON.stringify(envelope));
    } catch (err) {
      console.warn('Error enviando respaldo por localStorage:', err);
    }

    return envelope;
  }

  saveStateSnapshot(state) {
    try {
      localStorage.setItem(STATE_SNAPSHOT_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('No se pudo guardar snapshot de estado:', err);
    }
  }

  loadStateSnapshot() {
    try {
      const raw = localStorage.getItem(STATE_SNAPSHOT_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  destroy() {
    if (this.channel) {
      this.channel.removeEventListener('message', this._onChannelMessage);
      this.channel.close();
      this.channel = null;
    }
    window.removeEventListener('storage', this._onStorageEvent);
    this.listeners.clear();
  }
}
