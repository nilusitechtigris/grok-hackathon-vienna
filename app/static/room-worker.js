import { createHost } from './room-host.js';

const host = createHost();
self.onconnect = (e) => host.attach(e.ports[0]);
