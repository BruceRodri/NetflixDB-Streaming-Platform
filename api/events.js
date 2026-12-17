import { EventEmitter } from 'node:events';

// Observer: services publish content events; the server subscribes and writes structured audit logs.
export const domainEvents = new EventEmitter();
domainEvents.setMaxListeners(20);
