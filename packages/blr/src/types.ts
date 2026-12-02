export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";

export type Language = "ts" | "js";

export type VersionTuple = [number, number, number];
export type WorldBackend = "local" | "s3";
export type WorldPushPolicy = "authored" | "processed";
export type MinecraftChannel = "stable" | "preview";
export type WorldSyncProjectMode = "prompt" | "auto" | "manual";
export type WorldSyncRuntimeMode = "prompt" | "preserve" | "replace" | "backup";
export type WorldPackageFormat = "tar.gz" | "zip" | "mcworld";
export type WorldPackageLayout = "bedrock-root" | "com";
export type WorldImageDimension = "overworld" | "nether" | "end";
export type BebeDiagnosticSeverity = "ignore" | "warn" | "error";
export type BebeDiagnosticPipeline = "dev" | "build" | "package" | "check";

export type WorldProcessorCapability = "observer" | "artifact" | "transform";

export interface WorldProcessorApplyOn {
    dev: boolean;
    build: boolean;
    package: boolean;
    check: boolean;
    worldBuild: boolean;
    worldPush: boolean;
}

export interface BlurConfigWorldProcessorApplyOnFile {
    dev?: boolean;
    build?: boolean;
    package?: boolean;
    check?: boolean;
    worldBuild?: boolean;
    worldPush?: boolean;
}

/** Trusted project processor that derives artifacts or staged world mutations. */
export interface BlurConfigWorldProcessorFile {
    id: string;
    module: string;
    export?: string;
    sourceWorld: string;
    capabilities?: WorldProcessorCapability[];
    dependsOn?: string[];
    inputPaths?: string[];
    outputRoot?: string;
    payloadFileNames?: Record<string, string>;
    runtimePointerPath?: string;
    auditOutputPath?: string;
    applyOn?: BlurConfigWorldProcessorApplyOnFile;
}

export interface ResolvedWorldProcessorConfig {
    id: string;
    module: string;
    export: string;
    sourceWorld: string;
    capabilities: readonly WorldProcessorCapability[];
    dependsOn: readonly string[];
    inputPaths: readonly string[];
    outputRoot?: string;
    payloadFileNames: Readonly<Record<string, string>>;
    runtimePointerPath?: string;
    auditOutputPath?: string;
    applyOn: Readonly<WorldProcessorApplyOn>;
}

export type MinecraftProduct =
    | "BedrockGDK"
    | "PreviewGDK"
    | "BedrockUWP"
    | "PreviewUWP"
    | "Custom";

export type BdsPlatform = "win" | "linux";

export type PermissionLevel = "visitor" | "member" | "operator" | "custom";
export type PackageTarget =
    | "mctemplate"
    | "mcworld"
    | "mcaddon"
    | "behavior-pack"
    | "resource-pack"
    | "world"
    | "assets";

/**
 * Per-pack feature toggles for behavior-pack and resource-pack automation.
 */
export interface BlurConfigPackFeatureSelectionFile {
    /**
     * Whether the behavior pack is enabled in this automation context.
     */
    behaviorPack?: boolean;
    /**
     * Whether the resource pack is enabled in this automation context.
     */
    resourcePack?: boolean;
}

/**
 * Project-level Minecraft targeting defaults.
 */
export interface BlurConfigMinecraftFile {
    /**
     * Default Bedrock release channel used by local-server, local-deploy preference order, and version checks.
     */
    channel?: MinecraftChannel;
    /**
     * Target Minecraft version, for example `1.26.0.2`.
     */
    targetVersion?: string;
}

/**
 * Project-level defaults for `blr upgrade`.
 */
export interface BlurConfigUpgradeFile {
    /**
     * Refresh managed `AGENTS.md` content by default.
     */
    refreshAgents?: boolean;
    /**
     * Refresh dependency baselines in `package.json` by default.
     */
    refreshDependencies?: boolean;
}

/**
 * S3-compatible backend coordinates. Credentials should stay in environment variables, not here.
 */
export interface BlurConfigWorldS3File {
    /**
     * Bucket name used for remote world storage.
     */
    bucket?: string;
    /**
     * AWS region for the S3 client.
     */
    region?: string;
    /**
     * Optional custom S3-compatible endpoint.
     */
    endpoint?: string;
    /**
     * Static prefix prepended to remote world objects.
     */
    keyPrefix?: string;
    /**
     * Whether to include the project name in remote world object keys.
     */
    projectPrefix?: boolean;
    /**
     * Enable path-style S3 addressing for providers that require it.
     */
    forcePathStyle?: boolean;
    /**
     * Default remote world lock TTL in seconds.
     */
    lockTtlSeconds?: number;
}

/**
 * Optional remote world backend configuration.
 */
export interface BlurConfigWorldFile {
    /**
     * World source backend. Use `s3` to enable `blr world pull/push` against an S3-compatible store.
     */
    backend?: WorldBackend;
    /**
     * Which remote channel `blr world push` publishes by default. Processed
     * pushes require a current verified `blr world build` output.
     */
    pushPolicy?: WorldPushPolicy;
    /**
     * S3-compatible world backend coordinates.
     */
    s3?: BlurConfigWorldS3File;
}

/**
 * Pack inclusion defaults for packaging targets that embed project packs.
 */
export interface BlurConfigPackageWorldTemplateFile {
    /**
     * Pack inclusion defaults for packaging targets that embed project packs.
     */
    include?: BlurConfigPackFeatureSelectionFile;
}

/**
 * Raw project-world packaging defaults.
 */
export interface BlurConfigPackageWorldFile {
    /**
     * Archive format used by the `world` package target.
     */
    format?: WorldPackageFormat;
    /**
     * Archive entry layout used by the `world` package target.
     */
    layout?: WorldPackageLayout;
}

/**
 * World image export defaults for generated asset archives.
 */
export interface BlurConfigPackageAssetsWorldImageFile {
    /**
     * Whether the `assets` package target should include generated 2D world image PNGs.
     */
    enabled?: boolean;
    /**
     * World dimension to render for the generated image.
     */
    dimension?: WorldImageDimension;
    /**
     * Integer pixel scale applied to each world column.
     */
    scale?: number;
    /**
     * File name used for the primary loaded-columns PNG inside assets output.
     * Terrain, shade, and full variants are written beside it using the same stem.
     */
    fileName?: string;
}

/**
 * Generated reusable asset package defaults.
 */
export interface BlurConfigPackageAssetsFile {
    /**
     * Generated 2D world image settings.
     */
    worldImage?: BlurConfigPackageAssetsWorldImageFile;
}

/**
 * Packaging defaults for `blr package`.
 */
export interface BlurConfigPackageFile {
    /**
     * Default package target used when `blr package` is run without an explicit target.
     */
    defaultTarget?: PackageTarget;
    /**
     * Default package targets used when `blr package` is run without explicit targets.
     */
    defaultTargets?: PackageTarget[];
    /**
     * Pack inclusion defaults for packaging targets that embed project packs.
     */
    worldTemplate?: BlurConfigPackageWorldTemplateFile;
    /**
     * Raw project-world packaging defaults.
     */
    world?: BlurConfigPackageWorldFile;
    /**
     * Generated reusable asset package defaults.
     */
    assets?: BlurConfigPackageAssetsFile;
}

/**
 * Optional script build overrides.
 */
export interface BlurConfigRuntimeFile {
    /**
     * Project-relative runtime entry file. If omitted, blr infers `src/main.ts` or `src/main.js`.
     */
    entry?: string;
    /**
     * Project-relative bundled runtime output path before it is synced into staged pack output.
     */
    outFile?: string;
    /**
     * esbuild target for runtime bundling.
     */
    target?: string;
    /**
     * Whether runtime bundling should emit sourcemaps.
     */
    sourcemap?: boolean;
    /**
     * Bedrock modules that should stay external during runtime bundling.
     */
    externalModules?: string[];
}

/**
 * Per-pipeline severity overrides for a Bebe tooling diagnostic category.
 */
export interface BlurConfigBebeDiagnosticPolicyFile {
    /**
     * Severity during `blr dev`.
     */
    dev?: BebeDiagnosticSeverity;
    /**
     * Severity during `blr build`.
     */
    build?: BebeDiagnosticSeverity;
    /**
     * Severity during `blr package`.
     */
    package?: BebeDiagnosticSeverity;
    /**
     * Severity during validation/check-style pipelines.
     */
    check?: BebeDiagnosticSeverity;
}

/**
 * Bebe tooling diagnostics configuration.
 */
export interface BlurConfigBebeDiagnosticsFile {
    /**
     * How missing soft references, such as a quest referencing an absent zone, should be reported.
     */
    missingReferences?: BlurConfigBebeDiagnosticPolicyFile;
}

/**
 * In-game Bebe zone editor injection policy.
 */
export interface BlurConfigBebeZoneEditorFile {
    /**
     * Whether `blr dev` injects the editor runtime.
     */
    dev?: boolean;
    /**
     * Whether `blr package` includes the editor runtime in packaged script bundles.
     */
    package?: boolean;
}

/**
 * Project-level Bebe integration configuration.
 */
export interface BlurConfigBebeFile {
    /**
     * Bebe tooling diagnostic behavior.
     */
    diagnostics?: BlurConfigBebeDiagnosticsFile;
    /**
     * Zone editor injection policy.
     */
    zoneEditor?: BlurConfigBebeZoneEditorFile;
}

/**
 * Watch-mode defaults for `blr dev`.
 */
export interface BlurConfigWatchFile {
    /**
     * Project-relative watch path patterns. Files under `src/` reload local-server; pack paths resync without reload only when explicitly watched. Project-installed Bebe tooling can add asset source files such as `zones.json` or `render-anchors.json` automatically.
     */
    paths?: string[];
    /**
     * Watcher debounce time in milliseconds.
     */
    debounceMs?: number;
    /**
     * Default interactive selection for `watch-scripts`.
     */
    scriptsEnabledByDefault?: boolean;
    /**
     * Default interactive selection for `watch-world`.
     */
    worldEnabledByDefault?: boolean;
    /**
     * Default interactive selection for runtime server-state capture (`allowlist.json` and `permissions.json`).
     */
    allowlistEnabledByDefault?: boolean;
}

/**
 * Project-level defaults for `local-deploy`.
 */
export interface BlurConfigLocalDeployFile {
    /**
     * Whether `local-deploy` starts selected by default.
     */
    enabledByDefault?: boolean;
    /**
     * Pack copy defaults for this automation context.
     */
    copy?: BlurConfigPackFeatureSelectionFile;
}

/**
 * Project-level defaults for `local-server`.
 */
export interface BlurConfigLocalServerWorldSyncFile {
    /**
     * How `blr dev` should reconcile the project world against the remote pinned version.
     */
    projectWorldMode?: WorldSyncProjectMode;
    /**
     * How `blr dev` should seed the local-server runtime world from the project world.
     */
    runtimeWorldMode?: WorldSyncRuntimeMode;
}

/**
 * Local Link dashboard settings.
 */
export interface BlurConfigLocalServerLinkDashboardFile {
    /**
     * Whether the local Link bridge server exposes the built-in dashboard.
     */
    enabled?: boolean;
}

/**
 * Local Link bridge settings used when `local-server` is active.
 */
export interface BlurConfigLocalServerLinkFile {
    /**
     * Whether `blr dev --local-server` starts the local Link bridge server.
     */
    enabled?: boolean;
    /**
     * Host interface used by the local Link bridge server.
     */
    host?: string;
    /**
     * Port used by the local Link bridge server. Use 0 to let the OS choose a free port.
     */
    port?: number;
    /**
     * Built-in dashboard settings for the local Link bridge server.
     */
    dashboard?: BlurConfigLocalServerLinkDashboardFile;
}

/**
 * Project-level defaults for `local-server`.
 */
export interface BlurConfigLocalServerFile {
    /**
     * Whether `local-server` starts selected by default.
     */
    enabledByDefault?: boolean;
    /**
     * Active BDS world name.
     */
    worldName?: string;
    /**
     * Project-relative raw world source path, usually `worlds/<worldName>`.
     */
    worldSourcePath?: string;
    /**
     * Restart and reset the local server when the project world source changes.
     */
    restartOnWorldChange?: boolean;
    /**
     * Remove extra blank lines emitted after BDS scripting log entries.
     */
    compactScriptingLogs?: boolean;
    /**
     * Pack copy defaults for local-server staging.
     */
    copy?: BlurConfigPackFeatureSelectionFile;
    /**
     * Pack attachment defaults for local-server world hooks.
     */
    attach?: BlurConfigPackFeatureSelectionFile;
    /**
     * Fallback allowlist XUIDs when `server/allowlist.json` does not exist.
     */
    allowlist?: string[];
    /**
     * Fallback operator XUIDs when `server/permissions.json` does not exist.
     */
    operators?: string[];
    /**
     * Default BDS player permission level.
     */
    defaultPermissionLevel?: PermissionLevel;
    /**
     * Default BDS gamemode.
     */
    gamemode?: string;
    /**
     * World sync defaults for `blr dev`.
     */
    worldSync?: BlurConfigLocalServerWorldSyncFile;
    /**
     * Local Link bridge settings.
     */
    link?: BlurConfigLocalServerLinkFile;
}

/**
 * Project-level defaults for `blr dev`.
 */
export interface BlurConfigDevFile {
    /**
     * Watch-mode defaults.
     */
    watch?: BlurConfigWatchFile;
    /**
     * `local-deploy` defaults.
     */
    localDeploy?: BlurConfigLocalDeployFile;
    /**
     * `local-server` defaults.
     */
    localServer?: BlurConfigLocalServerFile;
}

/**
 * Project-level configuration for a BlurEngine Bedrock project.
 */
export interface BlurConfigFile {
    /** Project-local cache cleanup settings. */
    cache?: {
        /**
         * Expire unused CLI cache entries after this many days. Zero disables expiry.
         * @multipleOf 1
         * @minimum 0
         * @default 30
         */
        retentionDays?: number;
    };
    /**
     * JSON Schema reference used by editors such as VS Code and Cursor for completion, hover text, and validation.
     */
    $schema?: string;
    /**
     * Configuration schema version. Keep this at 1.
     */
    schemaVersion?: 1;
    /**
     * Generated-project scaffold version managed by blr. This is upgraded by `blr upgrade`, not by hand.
     */
    projectVersion?: number;
    /**
     * Required project namespace used by BlurEngine project logic.
     */
    namespace?: string;
    /**
     * Project-level Minecraft targeting defaults.
     */
    minecraft?: BlurConfigMinecraftFile;
    /**
     * Project-level defaults for `blr upgrade`.
     */
    upgrade?: BlurConfigUpgradeFile;
    /**
     * Optional remote world backend configuration.
     */
    world?: BlurConfigWorldFile;
    /**
     * Packaging defaults for `blr package`.
     */
    package?: BlurConfigPackageFile;
    /**
     * Optional script build overrides.
     */
    runtime?: BlurConfigRuntimeFile;
    /**
     * Bebe integration defaults.
     */
    bebe?: BlurConfigBebeFile;
    /**
     * Project-level defaults for `blr dev`.
     */
    dev?: BlurConfigDevFile;
    /**
     * Trusted project processors that derive artifacts or staged world mutations from an immutable selected world.
     */
    worldProcessors?: BlurConfigWorldProcessorFile[];
}

export interface PackManifestConfig {
    directory: string;
    manifestPath: string;
    displayName: string;
    description: string;
    headerUuid: string;
    moduleUuid: string;
    version: VersionTuple;
    minEngineVersion: VersionTuple;
}

export interface BlurProjectFeatures {
    behaviorPack: boolean;
    resourcePack: boolean;
    scripting: boolean;
}

export interface PackFeatureSelection {
    behaviorPack: boolean;
    resourcePack: boolean;
}

export interface BlurProject {
    cache: { retentionDays: number };
    schemaVersion: 1;
    projectVersion: number;
    configPath: string;
    packageJsonPath: string;
    namespace: string;
    worldProcessors: readonly ResolvedWorldProcessorConfig[];
    minecraft: {
        channel: MinecraftChannel;
        targetVersion: string;
        minEngineVersion: VersionTuple;
    };
    features: BlurProjectFeatures;
    automation: {
        localDeploy: {
            copy: PackFeatureSelection;
        };
        localServer: {
            copy: PackFeatureSelection;
            attach: PackFeatureSelection;
        };
        package: {
            worldTemplate: {
                include: PackFeatureSelection;
            };
        };
    };
    project: {
        name: string;
        packageName: string;
        version: string;
        description: string;
        packageManager: PackageManager;
        language: Language;
        packName: string;
    };
    runtime: {
        entry: string;
        outFile: string;
        target: string;
        sourcemap: boolean;
        externalModules: string[];
    };
    bebe: {
        zoneEditor: {
            dev: boolean;
            package: boolean;
        };
        diagnostics: {
            missingReferences: Record<
                BebeDiagnosticPipeline,
                BebeDiagnosticSeverity
            >;
        };
    };
    packs: {
        behavior?: PackManifestConfig;
        resource?: PackManifestConfig;
    };
    dev: {
        watch: {
            paths: string[];
            debounceMs: number;
            scriptsEnabledByDefault: boolean;
            worldEnabledByDefault: boolean;
            allowlistEnabledByDefault: boolean;
        };
        localDeploy: {
            enabledByDefault: boolean;
        };
        localServer: {
            enabledByDefault: boolean;
            worldName: string;
            worldSourcePath: string;
            restartOnWorldChange: boolean;
            compactScriptingLogs: boolean;
            allowlist: string[];
            operators: string[];
            defaultPermissionLevel: PermissionLevel;
            gamemode: string;
            link: {
                enabled: boolean;
                host: string;
                port: number;
                dashboard: {
                    enabled: boolean;
                };
            };
            worldSync: {
                projectWorldMode: WorldSyncProjectMode;
                runtimeWorldMode: WorldSyncRuntimeMode;
            };
        };
    };
    upgrade: {
        refreshAgents: boolean;
        refreshDependencies: boolean;
    };
    world: {
        backend: WorldBackend;
        pushPolicy: WorldPushPolicy;
        s3: {
            bucket: string;
            region: string;
            endpoint: string;
            keyPrefix: string;
            projectPrefix: boolean;
            forcePathStyle: boolean;
            lockTtlSeconds: number;
        };
    };
    package: {
        defaultTarget?: PackageTarget;
        defaultTargets?: PackageTarget[];
        world: {
            format: WorldPackageFormat;
            layout: WorldPackageLayout;
        };
        assets: {
            worldImage: {
                enabled: boolean;
                dimension: WorldImageDimension;
                scale: number;
                fileName: string;
            };
        };
    };
}

export interface BlurMachineSettings {
    localDeploy: {
        minecraftProduct: MinecraftProduct | "auto";
        minecraftDevelopmentPath: string;
    };
    localServer: {
        bdsVersion: string;
        platform: BdsPlatform | "auto";
        cacheDirectory: string;
        serverDirectory: string;
    };
}

export interface BlurMachineOverrides {
    minecraftProduct?: MinecraftProduct | "auto";
    minecraftDevelopmentPath?: string;
    bdsVersion?: string;
    bdsPlatform?: BdsPlatform | "auto";
    bdsCacheDirectory?: string;
    bdsServerDirectory?: string;
}
