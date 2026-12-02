import { randomUUID } from "node:crypto";
import {
    lstat,
    mkdir,
    readdir,
    realpath,
    rename,
    rm,
    unlink,
    writeFile,
} from "node:fs/promises";
import path from "node:path";
import { loadBlurConfig } from "./config.js";
import { readJson } from "./fs.js";
import { encodeCacheVersionId } from "./world-backend.js";
import { isProbablyLiveProcess } from "./world-internal-state.js";
import { isIntactRetiredWorldSet } from "./world-processing/processor-build.js";

const DAY = 86_400_000;
const HASH = /^[a-f0-9]{64}$/;
const BDS_ZIP =
    /^bedrock-server-(?:preview-)?\d+(?:\.\d+){2,3}-(?:win|linux)\.zip$/;
const EXPIRED_SET =
    /^\.blr-expired-[a-f0-9]{64}-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const STAMP = "cache-retention.stamp";
type JsonObject = Record<string, unknown>;

function object(value: unknown): value is JsonObject {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

// The caller starts at the canonical project root. Never traverse a junction
// or symlink in a fixed cache, state or reference path.
async function localStat(target: string, skipLinks = false) {
    try {
        const info = await lstat(target);
        if (
            info.isSymbolicLink() ||
            path.relative(target, await realpath(target)) !== ""
        ) {
            if (skipLinks) return undefined;
            throw new Error(`Linked cache or state path: ${target}`);
        }
        return info;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
            return undefined;
        throw error;
    }
}

async function entries(dir: string, skipLinks = true) {
    if (!(await localStat(dir, skipLinks))?.isDirectory()) return [];
    return readdir(dir, { withFileTypes: true });
}

async function directories(dir: string): Promise<string[]> {
    return (await entries(dir))
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(dir, entry.name));
}

async function readRecord(file: string): Promise<JsonObject | undefined> {
    const info = await localStat(file);
    if (!info) return undefined;
    if (!info.isFile()) throw new Error(`Invalid cache reference in ${file}`);
    const value = await readJson<unknown>(file);
    if (!object(value)) throw new Error(`Invalid cache reference in ${file}`);
    return value;
}

export async function cacheSweepDue(root: string): Promise<boolean> {
    const blr = path.join(root, ".blr");
    if (!(await localStat(blr))?.isDirectory()) return false;
    const stamp = await localStat(path.join(blr, "state", STAMP));
    if (!stamp?.isFile()) return true;
    const age = Date.now() - stamp.mtimeMs;
    return age < 0 || age >= DAY;
}

type Pins = { builds: Set<string>; archives: Set<string> };

async function reclaim(remove: () => Promise<void>): Promise<void> {
    try {
        await remove();
    } catch (error) {
        // An external program can have an archive or world file open on Windows.
        if (
            !["EBUSY", "EPERM", "EACCES", "ENOENT", "ENOTEMPTY"].includes(
                (error as NodeJS.ErrnoException).code ?? "",
            )
        )
            throw error;
    }
}

function collectReferences(value: unknown, pins: Pins): void {
    if (!value || typeof value !== "object") return;
    if (object(value)) {
        if (typeof value.worldBuildId === "string")
            pins.builds.add(value.worldBuildId);
        if (typeof value.versionId === "string")
            pins.archives.add(encodeCacheVersionId(value.versionId) + ".zip");
    }
    for (const child of Object.values(value)) collectReferences(child, pins);
}

async function expireFiles(
    dir: string,
    cutoff: number,
    matches: (name: string) => boolean,
): Promise<void> {
    for (const file of await entries(dir)) {
        if (!file.isFile() || !matches(file.name)) continue;
        const target = path.join(dir, file.name);
        const info = await localStat(target);
        if (info?.isFile() && info.mtimeMs < cutoff)
            await reclaim(() => unlink(target));
    }
}

async function expireDownloads(
    cache: string,
    cutoff: number,
    pins: Pins,
): Promise<void> {
    await expireFiles(path.join(cache, "bds"), cutoff, (name) =>
        BDS_ZIP.test(name),
    );
    const isWorldZip = (name: string) => {
        if (!name.endsWith(".zip") || pins.archives.has(name)) return false;
        const id = name.slice(0, -4);
        if (id === "null" || id === "unknown-version") return true;
        // Only the publisher's canonical encoding of a textual version ID is owned.
        return (
            id.length > 0 &&
            encodeCacheVersionId(
                Buffer.from(id, "base64url").toString("utf8"),
            ) === id
        );
    };
    for (const bucket of await directories(path.join(cache, "worlds"))) {
        for (const world of await directories(bucket)) {
            // Older BLR versions stored ZIPs directly beneath the world.
            await expireFiles(world, cutoff, isWorldZip);
            for (const channel of ["authored", "processed"]) {
                await expireFiles(
                    path.join(world, channel),
                    cutoff,
                    isWorldZip,
                );
            }
        }
    }
}

async function expireProcessorResults(
    cache: string,
    cutoff: number,
): Promise<void> {
    const root = path.join(cache, "world-processing");
    for (const processor of await directories(root)) {
        if (path.basename(processor) === "processed-worlds") continue;
        for (const entry of await entries(processor)) {
            if (!entry.isFile() || !/^[a-f0-9]{64}\.json$/.test(entry.name))
                continue;
            const target = path.join(processor, entry.name);
            const info = await localStat(target);
            if (!info || info.mtimeMs >= cutoff) continue;
            const result = await readRecord(target).catch(() => undefined);
            if (
                result?.schemaVersion === 1 &&
                result.logicalInputHash === entry.name.slice(0, -5) &&
                typeof result.resultHash === "string" &&
                object(result.result)
            ) {
                await reclaim(() => unlink(target));
            }
        }
    }
}

async function expireSnapshots(
    blr: string,
    cutoff: number,
    pins: Pins,
): Promise<void> {
    const lineages: string[] = [];
    const receipts = path.join(
        blr,
        "cache",
        "world-processing",
        "processed-worlds",
    );
    for (const entry of await entries(receipts, false)) {
        if (!/^[a-f0-9]{64}\.json$/.test(entry.name)) continue;
        const target = path.join(receipts, entry.name);
        const receipt = await readRecord(target);
        if (
            typeof receipt?.worldBuildId !== "string" ||
            !HASH.test(receipt.worldBuildId)
        )
            throw new Error(`Unreadable processed-world receipt: ${target}`);
        pins.builds.add(receipt.worldBuildId);
    }
    for (const world of await directories(
        path.join(blr, "world-processing", "worlds"),
    )) {
        for (const lineage of await directories(world)) {
            const pointer = await readRecord(
                path.join(lineage, "current.json"),
            );
            if (!pointer) continue;
            const id = pointer.worldBuildId;
            if (
                pointer.schemaVersion !== 1 ||
                typeof id !== "string" ||
                !HASH.test(id) ||
                pointer.worldName !== path.basename(world) ||
                pointer.manifest !== `sets/${id}/manifest.json` ||
                pointer.world !== `sets/${id}/world`
            ) {
                throw new Error(`Invalid current world pointer in ${lineage}`);
            }
            pins.builds.add(id);
            lineages.push(lineage);
        }
    }
    // Collect all pointers before considering any immutable set for deletion.
    for (const lineage of lineages) {
        const sets = path.join(lineage, "sets");
        for (const dir of await directories(sets)) {
            const id = path.basename(dir);
            if (EXPIRED_SET.test(id)) {
                await reclaim(() => rm(dir, { recursive: true }));
                continue;
            }
            if (!HASH.test(id) || pins.builds.has(id)) continue;
            const info = await localStat(dir);
            if (!info || info.mtimeMs >= cutoff) continue;
            if (
                !(await isIntactRetiredWorldSet(
                    dir,
                    path.basename(path.dirname(lineage)),
                    path.basename(lineage),
                    cutoff,
                ))
            )
                continue;
            // An interrupted recursive removal must never leave a partial set at
            // its immutable ID. The next sweep finishes detached removals.
            const retired = path.join(
                sets,
                `.blr-expired-${id}-${randomUUID()}`,
            );
            await reclaim(async () => {
                await rename(dir, retired);
                await rm(retired, { recursive: true });
            });
        }
    }
}

export async function expireProjectCaches(root: string): Promise<void> {
    const { config } = await loadBlurConfig(root, {
        allowProjectVersionMismatch: true,
    });
    const days = config.cache.retentionDays;
    if (days === 0) return;
    const blr = path.join(root, ".blr");
    const state = path.join(blr, "state");
    await localStat(state);
    const cache = path.join(blr, "cache");
    const pins: Pins = { builds: new Set(), archives: new Set() };
    const internal = await readRecord(path.join(state, "world-state.json"));
    const session = internal?.localServerSession;
    if (
        object(session) &&
        typeof session.processId === "number" &&
        isProbablyLiveProcess(session.processId)
    )
        return;
    for (const record of [
        internal,
        await readRecord(path.join(root, "worlds", "worlds.json")),
    ]) {
        if (!record) continue;
        if (record.schemaVersion !== 1 || !Array.isArray(record.worlds))
            throw new Error("Unrecognized saved world state");
        collectReferences(record.worlds, pins);
    }
    const cutoff = Date.now() - days * DAY;
    await expireDownloads(cache, cutoff, pins);
    await expireProcessorResults(cache, cutoff);
    await expireSnapshots(blr, cutoff, pins);
    await mkdir(state, { recursive: true });
    await localStat(state);
    const temp = path.join(state, `.cache-retention-${randomUUID()}.tmp`);
    await writeFile(temp, "", { flag: "wx" });
    try {
        await rename(temp, path.join(state, STAMP));
    } finally {
        await rm(temp, { force: true });
    }
}
