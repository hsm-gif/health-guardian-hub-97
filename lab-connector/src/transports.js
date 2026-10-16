// Physical links to an analyzer:
//   tcp-server  the connector listens, the analyzer connects (most common)
//   tcp-client  the connector connects to the analyzer (or its middleware)
//   serial      RS-232 port, through the optional "serialport" package
//               (npm install serialport inside lab-connector/)
import net from "node:net";

/**
 * Starts the transport of an analyzer. `onConnect(write)` is called for each
 * new connection and returns { feed, close } (see createChannel).
 * Returns a handle with close().
 */
export async function startTransport(transport, onConnect, log = () => {}) {
  if (transport.type === "tcp-server") return tcpServer(transport, onConnect, log);
  if (transport.type === "tcp-client") return tcpClient(transport, onConnect, log);
  if (transport.type === "serial") return serial(transport, onConnect, log);
  throw new Error(`unknown transport ${transport.type}`);
}

function tcpServer({ port, host = "0.0.0.0", allow }, onConnect, log) {
  let current = null;
  const server = net.createServer((socket) => {
    const peer = socket.remoteAddress?.replace(/^::ffff:/, "") ?? "";
    if (allow?.length && !allow.includes(peer)) {
      log({ level: "warn", event: "connection_refused", peer });
      socket.destroy();
      return;
    }
    // One analyzer per port: a new connection replaces the previous one.
    current?.socket.destroy();
    const channel = onConnect((buf) => socket.write(buf));
    current = { socket, channel };
    log({ level: "info", event: "analyzer_connected", peer, port });
    socket.on("data", (d) => channel.feed(d));
    socket.on("error", (e) => log({ level: "warn", event: "socket_error", error: e.message }));
    socket.on("close", () => {
      channel.close();
      if (current?.socket === socket) current = null;
      log({ level: "info", event: "analyzer_disconnected", peer });
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      log({ level: "info", event: "listening", port: server.address().port });
      resolve({
        port: server.address().port,
        close: () =>
          new Promise((ok) => {
            current?.socket.destroy();
            server.close(() => ok());
          }),
      });
    });
  });
}

function tcpClient({ host, port, reconnectMs = 5_000 }, onConnect, log) {
  let stopped = false;
  let socket = null;
  let timer = null;
  const connect = () => {
    socket = net.connect({ host, port });
    let channel = null;
    socket.on("connect", () => {
      channel = onConnect((buf) => socket.write(buf));
      log({ level: "info", event: "analyzer_connected", host, port });
    });
    socket.on("data", (d) => channel?.feed(d));
    socket.on("error", (e) => log({ level: "warn", event: "socket_error", error: e.message }));
    socket.on("close", () => {
      channel?.close();
      if (!stopped) timer = setTimeout(connect, reconnectMs);
    });
  };
  connect();
  return {
    close: async () => {
      stopped = true;
      clearTimeout(timer);
      socket?.destroy();
    },
  };
}

async function serial(
  { path, baudRate = 9600, dataBits = 8, parity = "none", stopBits = 1 },
  onConnect,
  log,
) {
  let SerialPort;
  try {
    ({ SerialPort } = await import("serialport"));
  } catch {
    throw new Error('serial transport: run "npm install serialport" in lab-connector/ first');
  }
  const port = new SerialPort({ path, baudRate, dataBits, parity, stopBits });
  const channel = onConnect((buf) => port.write(buf));
  port.on("open", () => log({ level: "info", event: "serial_open", path, baudRate }));
  port.on("data", (d) => channel.feed(d));
  port.on("error", (e) => log({ level: "error", event: "serial_error", error: e.message }));
  return { close: () => new Promise((ok) => port.close(() => ok())) };
}
