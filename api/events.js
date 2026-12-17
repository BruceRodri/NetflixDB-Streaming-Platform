import { EventEmitter } from 'node:events';

// OBSERVADOR: LOS SERVICIOS PUBLICAN EVENTOS DE CONTENIDO Y EL SERVIDOR LOS REGISTRA ESTRUCTURADAMENTE.
export const domainEvents = new EventEmitter();
domainEvents.setMaxListeners(20);
