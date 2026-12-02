import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
    mkdir,
    readFile,
    readdir,
    rm,
    stat,
    symlink,
    utimes,
    writeFile,
} from "node:fs/promises";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { exists } from "../src/fs.js";
import { hashCanonicalJson } from "../src/world-processing/canonical-json.js";
import {
    createTempDirectory,
    getBuiltCliEntry,
    runBuiltCli,
    writeJsonFile,
} from "./helpers.js";

const DAY = 86_400_000;
const old = new Date(Date.now() - 40 * DAY);
const bdsName = "bedrock-server-1.26.3.1-win.zip";
const dev = ["dev", "--local-deploy", "false", "--local-server", "false"];

async function project(t: TestContext): Promise<string> {
    const workspace = await createTempDirectory(t, "blr-retention-");
    const created = runBuiltCli(
        [
            "create",
            "example-project",
            "--namespace",
            "example",
            "--package-manager",
            "npm",
            "--behavior-pack",
            "true",
            "--resource-pack",
            "false",
            "--scripts",
            "false",
            "--yes",
            "--no-install",
        ],
        workspace,
    );
    assert.equal(created.status, 0, created.stderr || created.stdout);
    return path.join(workspace, "example-project");
}

function run(args: string[], root: string, env?: NodeJS.ProcessEnv): void {
    const result = runBuiltCli(args, root, { env });
    assert.equal(result.status, 0, result.stderr || result.stdout);
}

async function file(
    root: string,
    name: string,
    contents = "keep",
    date = old,
): Promise<string> {
    const target = path.join(root, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, contents);
    await utimes(target, date, date);
    return target;
}

async function snapshot(lineage: string, label: string) {
    const digest = createHash("sha256").update(label).digest("hex");
    const logical = {
        schemaVersion: 1,
        worldName: "Example",
        pipeline: "dev",
        sourceIdentity: label,
        worldContentHash: digest,
        mutationPlanHash: digest,
        processors: [],
        artifacts: [],
    };
    const id = hashCanonicalJson(logical);
    const dir = path.join(lineage, "sets", id);
    await file(dir, "world/level.dat", label);
    await file(
        dir,
        "manifest.json",
        JSON.stringify({
            ...logical,
            worldBuildId: id,
            worldFiles: [
                {
                    path: "level.dat",
                    size: Buffer.byteLength(label),
                    contentHash: digest,
                },
            ],
        }),
    );
    await utimes(path.join(dir, "world"), old, old);
    await utimes(dir, old, old);
    return { dir, id };
}

test("dev expires owned old entries as units and protects referenced worlds, edits and project data", async (t) => {
    const root = await project(t);
    const blr = path.join(root, ".blr");
    const lineage = path.join(blr, "world-processing/worlds/Example/dev");
    const [retired, current, receipt, published, modified, recent] =
        await Promise.all(
            [
                "retired",
                "current",
                "receipt",
                "published",
                "edited",
                "recent",
            ].map((label) => snapshot(lineage, label)),
        );
    await file(
        lineage,
        "current.json",
        JSON.stringify({
            schemaVersion: 1,
            worldName: "Example",
            worldBuildId: current.id,
            manifest: `sets/${current.id}/manifest.json`,
            world: `sets/${current.id}/world`,
        }),
    );
    await file(
        blr,
        `cache/world-processing/processed-worlds/${receipt.id}.json`,
        JSON.stringify({ worldBuildId: receipt.id }),
    );
    const saved = await file(
        blr,
        "state/world-state.json",
        JSON.stringify({
            schemaVersion: 1,
            worlds: [
                {
                    name: "Example",
                    processedPublication: { worldBuildId: published.id },
                },
            ],
        }),
    );
    await file(modified.dir, "world/level.dat", "other"); // same byte length
    const today = new Date();
    await utimes(path.join(recent.dir, "world/level.dat"), today, today);
    const zip = await file(blr, "cache/bds/" + bdsName);
    const fresh = await file(
        blr,
        "cache/bds/bedrock-server-1.26.4.1-win.zip",
        "fresh",
        new Date(Date.now() - 29 * DAY),
    );
    const remoteVersion =
        Buffer.from("old-version").toString("base64url") + ".zip";
    const oldFlat = await file(
        blr,
        "cache/worlds/bucket/Example/" + remoteVersion,
    );
    const oldChannel = await file(
        blr,
        "cache/worlds/bucket/Example/authored/" + remoteVersion,
    );
    const pinned = await file(
        blr,
        "cache/worlds/bucket/Example/processed/" +
            Buffer.from("pinned").toString("base64url") +
            ".zip",
    );
    await file(
        root,
        "worlds/worlds.json",
        JSON.stringify({
            schemaVersion: 1,
            worlds: [
                {
                    name: "Example",
                    remoteFingerprint: "fingerprint",
                    versionId: "pinned",
                },
            ],
        }),
    );
    const logicalInputHash = "e".repeat(64);
    const result = await file(
        blr,
        `cache/world-processing/example-processor/${logicalInputHash}.json`,
        JSON.stringify({
            schemaVersion: 1,
            logicalInputHash,
            resultHash: hashCanonicalJson({}),
            result: {},
        }),
    );
    const other = await Promise.all(
        [
            "cache/bds/notes.zip",
            "cache/worlds/bucket/Example/authored/notes.zip",
            "cache/experiments/results.json",
            "bds/version/server/worlds/Example/db/CURRENT",
            "backups/world.zip",
            "verification/results.json",
            "quarantine/data",
        ].map((name) => file(blr, name)),
    );
    const orphanRemoval = path.join(
        lineage,
        "sets",
        `.blr-expired-${retired.id}-aad8e4af-de29-4d92-81e3-64b789e692d6`,
    );
    await file(orphanRemoval, "world/partial");
    run([...dev, "--watch", "false"], root);
    for (const target of [
        zip,
        oldFlat,
        oldChannel,
        result,
        retired.dir,
        orphanRemoval,
    ])
        assert.equal(await exists(target), false, target);
    for (const target of [
        fresh,
        pinned,
        saved,
        current.dir,
        receipt.dir,
        published.dir,
        modified.dir,
        recent.dir,
        ...other,
    ])
        assert.equal(await exists(target), true, target);
    assert.equal(
        await readFile(path.join(modified.dir, "world/level.dat"), "utf8"),
        "other",
    );
    const stamp = path.join(blr, "state/cache-retention.stamp");
    const completed = (await stat(stamp)).mtimeMs;
    await file(blr, "cache/bds/" + bdsName);
    run(["clean"], root);
    assert.equal((await stat(stamp)).mtimeMs, completed);
    assert.equal(await exists(zip), true);
    await utimes(stamp, old, old);
    run(["clean"], root);
    assert.equal(await exists(zip), false);
});

test("help, reports, dry runs and disabled expiry preserve project cache and timestamps", async (t) => {
    const root = await project(t);
    const blr = path.join(root, ".blr");
    const archive = await file(blr, "cache/bds/" + bdsName);
    const timestamp = (await stat(archive)).mtimeMs;
    for (const args of [
        ["--help"],
        ["dev", "--help"],
        ["system", "info", "--include-remote", "false"],
        ["world", "build", "--check"],
        ["world", "build", "--dry-run"],
        ["upgrade", "--dry-run"],
    ])
        run(args, root);
    run(["clean"], root, { BLR_CACHE_RETENTIONDAYS: "0" });
    assert.equal((await stat(archive)).mtimeMs, timestamp);
    assert.equal(
        await exists(path.join(blr, "state/cache-retention.stamp")),
        false,
    );
    await utimes(
        archive,
        new Date(Date.now() - 3 * DAY),
        new Date(Date.now() - 3 * DAY),
    );
    run(["clean"], root, { BLR_CACHE_RETENTIONDAYS: "2" });
    assert.equal(await exists(archive), false);
});

test("a second BLR command defers expiry throughout a live dev watcher and recovers after its process exits", async (t) => {
    const root = await project(t);
    const blr = path.join(root, ".blr");
    const archive = await file(blr, "cache/bds/" + bdsName);
    const stamp = await file(
        blr,
        "state/cache-retention.stamp",
        "",
        new Date(),
    );
    const watcher = spawn(
        process.execPath,
        [
            getBuiltCliEntry(),
            ...dev,
            "--watch",
            "true",
            "--watch-scripts",
            "true",
        ],
        { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
    );
    const exit = once(watcher, "exit");
    let output = "";
    try {
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(
                () =>
                    reject(
                        new Error("Watcher did not become ready: " + output),
                    ),
                20000,
            );
            watcher.stdout.on("data", (chunk) => {
                output += String(chunk);
                if (output.includes("Watching for changes")) {
                    clearTimeout(timer);
                    resolve();
                }
            });
            watcher.stderr.on("data", (chunk) => {
                output += String(chunk);
            });
            watcher.once("exit", () => {
                clearTimeout(timer);
                reject(new Error("Watcher exited: " + output));
            });
            watcher.once("error", (error) => {
                clearTimeout(timer);
                reject(error);
            });
        });
        await utimes(stamp, old, old);
        const otherTemp = await createTempDirectory(t, "blr-other-command-");
        run(["clean"], root, {
            TEMP: otherTemp,
            TMP: otherTemp,
            TMPDIR: otherTemp,
        });
        assert.equal(await exists(archive), true);
        assert.ok((await stat(stamp)).mtimeMs < Date.now() - DAY);
    } finally {
        if (watcher.exitCode === null && watcher.signalCode === null)
            watcher.kill("SIGKILL");
        await exit;
    }
    run(["clean"], root);
    assert.equal(await exists(archive), false);
});

test("linked cache roots and malformed references preserve external files and immutable worlds", async (t) => {
    const root = await project(t);
    const outside = await createTempDirectory(t);
    const target = await file(outside, bdsName);
    const blr = path.join(root, ".blr");
    await mkdir(path.join(blr, "cache"), { recursive: true });
    const link = path.join(blr, "cache/bds");
    await symlink(
        outside,
        link,
        process.platform === "win32" ? "junction" : "dir",
    );
    run(["clean"], root);
    assert.equal(await exists(target), true);
    await rm(link);
    await utimes(path.join(blr, "state/cache-retention.stamp"), old, old);
    const lineage = path.join(blr, "world-processing/worlds/Example/dev");
    const set = await snapshot(lineage, "orphan");
    await file(lineage, "current.json", "{");
    run(["clean"], root);
    assert.equal(await exists(set.dir), true);
    assert.deepEqual(await readdir(outside), [bdsName]);
});
