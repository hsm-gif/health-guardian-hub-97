// Exposes a minimal, allow-listed API to the sandboxed renderer.
"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const call = (channel) => (payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld("medilink", {
  info: call("app:info"),
  activate: call("session:activate"),
  verifyMfa: call("session:verifyMfa"),
  unlock: call("session:unlock"),
  lock: call("session:lock"),
  forget: call("session:forget"),
  status: call("session:status"),
  list: call("data:list"),
  create: call("data:create"),
  update: call("data:update"),
  conflicts: call("sync:conflicts"),
  resolve: call("sync:resolve"),
  sync: call("sync:now"),
  openOnline: call("app:openOnline"),
  updateStatus: call("update:status"),
  checkUpdates: call("update:check"),
  installUpdate: call("update:install"),
  printAgentStatus: call("printAgent:status"),
  printAgentConfigure: call("printAgent:configure"),
  printAgentDisable: call("printAgent:disable"),
  on: (event, cb) => {
    if (!["session:locked", "sync:done", "update:status", "printAgent:status"].includes(event))
      return () => {};
    const listener = (_e, data) => cb(data);
    ipcRenderer.on(event, listener);
    return () => ipcRenderer.removeListener(event, listener);
  },
});
