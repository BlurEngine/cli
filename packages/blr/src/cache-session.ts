import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { unlinkSync } from "node:fs";
import {
    lstat,
    mkdir,
    readdir,
    realpath,
    rename,
    unlink,
    writeFile,
} from "node:fs/promises";
import { createConnection, createServer, type Socket } from "node:net";
import os from "node:os";
import path from "node:path";
import { cacheSweepDue, expireProjectCaches } from "./cache-retention.js";
import { BLR_CONFIG_FILE } from "./constants.js";
import { exists } from "./fs.js";

// Use the same local registry even when two builds override TEMP or TMPDIR.
// Short POSIX socket paths also work on systems with a 104-byte address limit.
function registryDirectory(): string {
    return process.platform === "win32"
        ? path.join(os.userInfo().homedir, ".cache", "blurengine", "sessions")
        : path.join("/tmp", "blr-cache-sessions-" + process.getuid!());
}

function endpoint(registry: string, id: string): string {
    return process.platform === "win32"
        ? "\\\\.\\pipe\\blr-cache-" + id
        : path.join(registry, id + ".sock");
}

function contact(address: string, waitForSweep: boolean): Promise<boolean> {
    return new Promise((resolve, reject) => {
        const socket = createConnection(address);
        let connected = false;
        socket.once("connect", () => {
            connected = true;
            if (!waitForSweep) socket.destroy();
        });
        socket.once("error", (error: NodeJS.ErrnoException) => {
            if (
                !["ENOENT", "ECONNREFUSED", "ECONNRESET", "EPIPE"].includes(
                    error.code ?? "",
                )
            )
                reject(error);
        });
        socket.once("close", () => resolve(connected));
    });
}

/** A command retains its lease after dev has installed its watchers and returned. */
export async function startProjectCacheSession(
    projectDirectory: string,
    allowSweep: boolean,
): Promise<void> {
    const root = await realpath(projectDirectory);
    if (!(await exists(path.join(root, BLR_CONFIG_FILE)))) return;
    const project = createHash("sha256")
        .update(process.platform === "win32" ? root.toLowerCase() : root)
        .digest("hex");
    const registry = registryDirectory();
    await mkdir(registry, { recursive: true, mode: 0o700 });
    const registryInfo = await lstat(registry);
    if (
        !registryInfo.isDirectory() ||
        (process.getuid &&
            (registryInfo.uid !== process.getuid() ||
                (registryInfo.mode & 0o077) !== 0))
    ) {
        throw new Error("The local cache session directory is not private.");
    }
    const id = randomUUID();
    const address = endpoint(registry, id);
    let sweeping = allowSweep && (await cacheSweepDue(root));
    const waiting = new Set<Socket>();
    const server = createServer((socket) => {
        socket.on("error", () => {});
        if (!sweeping) {
            socket.end();
            return;
        }
        waiting.add(socket);
        socket.once("close", () => waiting.delete(socket));
    });
    server.listen(address).unref();
    await once(server, "listening");
    const prefix = project + ".";
    const use = prefix + id + ".use";
    let own = sweeping ? prefix + id + ".sweep" : use;
    process.once("exit", () => {
        for (const file of [
            path.join(registry, own),
            ...(process.platform === "win32" ? [] : [address]),
        ]) {
            try {
                unlinkSync(file);
            } catch {
                /* A later command can reap an interrupted session. */
            }
        }
    });

    async function hasPeers(waitForSweeps: boolean): Promise<boolean> {
        for (const name of await readdir(registry)) {
            if (name === own || !name.startsWith(prefix)) continue;
            const match = /^([a-f0-9-]{36})\.(use|sweep)$/.exec(
                name.slice(prefix.length),
            );
            if (!match || (waitForSweeps && match[2] !== "sweep")) continue;
            const peer = endpoint(registry, match[1]);
            if (await contact(peer, waitForSweeps)) {
                if (!waitForSweeps) return true;
            } else {
                // Kernel endpoints die with their owner, including after a crash
                // and PID reuse. Each endpoint name belongs to one session only.
                await unlink(path.join(registry, name)).catch(() => {});
                if (process.platform !== "win32")
                    await unlink(peer).catch(() => {});
            }
        }
        return false;
    }

    // Announce before checking peers. A newcomer either makes us defer or
    // waits on our endpoint before it can consume cache entries.
    await writeFile(path.join(registry, own), "", { flag: "wx", mode: 0o600 });
    if (sweeping) {
        try {
            if (!(await hasPeers(false)) && (await cacheSweepDue(root)))
                await expireProjectCaches(root);
        } catch (error) {
            console.warn(
                "[cache] Skipped cache maintenance:",
                error instanceof Error ? error.message : String(error),
            );
        } finally {
            sweeping = false;
            for (const socket of waiting) socket.end();
            await rename(path.join(registry, own), path.join(registry, use));
            own = use;
        }
    }
    await hasPeers(true);
}
