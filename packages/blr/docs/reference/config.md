# Config Reference

## Purpose

`blr.config.json` stores project state and project-level behavior.

It does not store machine-local runtime overrides such as:

- BDS version
- BDS cache directory
- BDS server directory
- Minecraft development root
- Minecraft product target

Those belong to CLI flags or environment variables.

Project-aware commands also load the closest `.env.local` automatically before resolving config and environment-based overrides.

Canonical build and package output belongs under `dist/`:

- `dist/stage/` for staged build output consumed by `local-deploy`, `local-server`, and packaging
- `dist/packages/` for packaged distributable artifacts
- `dist/assets/` for generated reusable assets such as `blr world image` output

CLI runtime/provisioning state belongs under `.blr/`.

Interactive prompt silence and internal world sync state both live under `.blr/state/`.

## Cache retention

Set `cache.retentionDays` in `blr.config.json` to the number of whole days an unused cache entry should be kept. Existing projects default to 30 days. Set it to `0` to disable automatic expiry.

```json
{
  "cache": { "retentionDays": 30 }
}
```

Project work commands, including `npm run dev`, check at startup. A successful sweep is recorded under `.blr/state/` and covers the next 24 hours for that project. Overlapping commands defer cleanup while another local BLR session is using the project. An idle project is checked the next time a work command runs.

Expiry covers BLR's default Bedrock server ZIP cache, downloaded world ZIPs, cached processor results and superseded processed-world sets. BLR records cache hits by updating the entry's modification time on work commands. Existing entries use their recorded modification time. A set must match its published manifest and file hashes before removal. Current pointers, saved world versions and publication receipts protect their referenced entries. Runtime servers and worlds, backups, custom cache paths and user-created work directories are outside the cleanup scope.

## Default Minimal File

Generated projects start with:

```json
{
  "$schema": "./node_modules/@blurengine/cli/schema/blr.config.schema.json",
  "schemaVersion": 1,
  "projectVersion": 1,
  "namespace": "my_namespace",
  "minecraft": {
    "channel": "stable",
    "targetVersion": "1.26.0.2"
  }
}
```

## Schema

### `schemaVersion`

- optional in practice but generated as `1`
- if present, must be `1`

### `$schema`

- generated and managed by `blr`
- points editors such as VS Code and Cursor at the packaged JSON Schema for `blr.config.json`

Current generated value:

```json
"$schema": "./node_modules/@blurengine/cli/schema/blr.config.schema.json"
```

Behavior:

- enables completion, hover descriptions, and validation in editors that support JSON Schema
- `blr upgrade` reconciles this field if it is missing or stale
- the schema file shipped in `@blurengine/cli` is generated automatically from TypeScript definitions during the package build and prepack flow

Note:

- this local package path works well for npm/pnpm-style installs where `node_modules/` is present
- once `@blurengine/cli` is published, it becomes easier to switch this to a hosted schema URL if we want editor support that does not depend on `node_modules/`

### `projectVersion`

- generated and managed by `blr`
- tracks the generated-project scaffold contract, not the config schema
- current value: `1`

Behavior:

- normal project commands expect the project to already be on the current `projectVersion`
- if the project is behind, `blr` tells you to run `blr upgrade` first
- `blr upgrade` runs ordered project migrations and then updates this field

Notes:

- `schemaVersion` and `projectVersion` are intentionally separate
- `schemaVersion` is for the shape of `blr.config.json`
- `projectVersion` is for the overall generated-project layout and managed scaffold behavior

### `namespace`

- required
- project namespace used by BlurEngine project logic

### `minecraft`

Optional project-level Minecraft targeting.

Fields:

- `channel`: `stable | preview`
- `targetVersion`: target Minecraft version, for example `1.26.0.2`

Behavior:

- drives the project target version that `blr` uses for:
  - packaged `mctemplate` `base_game_version`
  - default BDS version when no CLI or machine-local env override is provided
- drives the project Bedrock release channel across:
  - BDS stable vs preview download resolution
  - interactive `blr dev` update prompting
  - local-deploy auto-detection preference order when the deploy product is still `auto`
- pack manifests keep their authored `header.min_engine_version`; `blr build` and `blr dev` do not rewrite that field during staging
- during interactive `blr dev` runs that select `local-server`, `blr` can prompt to update this field when the active local-server version came from `blr.config.json`
- CLI- or environment-sourced version overrides do not trigger `dev` upgrade prompts for `minecraft.targetVersion`
- `blr minecraft check` and `blr minecraft update` provide the same version workflow without starting `dev`
- must be a valid `major.minor.patch` or `major.minor.patch.build` Minecraft version

Defaults if omitted:

- `channel`: `stable`
- `targetVersion`: `1.26.0.2`

Notes:

- this does not currently auto-resolve the correct `@minecraft/*` npm dependency matrix for arbitrary versions
- dependency alignment remains governed by the CLI baseline and `blr upgrade`

### `upgrade`

Optional project-level upgrade behavior.

Fields:

- `refreshAgents`: whether `blr upgrade` should refresh managed `AGENTS.md` content by default
- `refreshDependencies`: whether `blr upgrade` should refresh dependency baselines in `package.json` by default

Defaults if omitted:

- `refreshAgents`: `true`
- `refreshDependencies`: `true`

Behavior:

- `blr upgrade` always runs project scaffold migrations up to the current `projectVersion`
- `refreshDependencies` only controls dependency baseline alignment
- `refreshAgents` only controls managed `AGENTS.md` refresh
- `blr upgrade` also reconciles managed package scripts and the managed `.gitignore` block

### `world`

Optional world source backend configuration.

Fields:

- `backend`: `local | s3`
- `pushPolicy`: `authored | processed`
- `s3.bucket`: bucket name for remote world storage
- `s3.region`: region for the S3 client
- `s3.endpoint`: optional custom S3-compatible endpoint
- `s3.keyPrefix`: optional static prefix prepended to all world objects
- `s3.projectPrefix`: whether to include the project name in object keys
- `s3.forcePathStyle`: path-style addressing for S3-compatible providers that require it
- `s3.lockTtlSeconds`: default remote lock TTL

Defaults if omitted:

- `backend`: `local`
- `pushPolicy`: `authored`
- `s3.bucket`: empty
- `s3.region`: empty in config, then resolved from `AWS_REGION` / `AWS_DEFAULT_REGION`, then `us-east-1`
- `s3.endpoint`: empty
- `s3.keyPrefix`: `worlds`
- `s3.projectPrefix`: `false`
- `s3.forcePathStyle`: `false`
- `s3.lockTtlSeconds`: `14400`

Notes:

- `blr.config.json` stores backend coordinates, not credentials
- credentials should come from the AWS SDK default credential chain, such as:
  - `AWS_ACCESS_KEY_ID`
  - `AWS_SECRET_ACCESS_KEY`
  - `AWS_SESSION_TOKEN`
  - `AWS_PROFILE`
- `s3.endpoint` and `s3.forcePathStyle` allow S3-compatible backends such as MinIO, R2, and similar services
- object keys are readable and stable:
  - `<keyPrefix>/<worldName>.zip`
  - `<keyPrefix>/<worldName>.lock.json`
- if `projectPrefix` is enabled, the layout becomes:
  - `<keyPrefix>/<projectName>/<worldName>.zip`
  - `<keyPrefix>/<projectName>/<worldName>.lock.json`
- bucket versioning is required for versioned remote world workflows:
  - `blr world pull`
  - `blr world versions`
  - `blr world pull --version-id`
  - `blr world push`
  - remote world sync behavior in `blr dev`
- `blr world list` and `blr world status` still work when bucket versioning is unavailable
- the lock object is the concurrency boundary; world naming is no longer overloaded with hashes
- `blr dev` and `blr package` consume the local project world source
- successful versioned remote world pull and push operations create or refresh `worlds/worlds.json`
- `worlds/worlds.json` only appears after `blr world` establishes remote version state; generated projects do not create it up front
- tracked world entries store:
  - `name`
  - `remoteFingerprint`
  - `versionId`
- `blr world push` also writes BlurEngine provenance onto the uploaded object by using standard S3 user metadata through the SDK `Metadata` field
- that provenance can include who pushed the world and the optional push reason
- this is not AWS-only naming; S3-compatible providers that preserve object metadata can expose the same information
- if a provider strips or does not return that metadata, `blr` treats push provenance as unavailable and says so in command output
- `remoteFingerprint` lets `blr` detect when the current `blr.config.json` points at a different remote world lineage than the stored project pin
- if that fingerprint drifts, `blr` ignores the stale pin until the next successful remote world action refreshes it
- internal runtime bookkeeping lives in `.blr/state/world-state.json`
- that internal state tracks:
  - the last remote version materialized into the project world
  - the last project-world source seeded into the local-server runtime world
  - the active local-server watch-world session, when present
- `.blr/cache/worlds/` now keeps only downloaded zip archives:
  - `.blr/cache/worlds/<bucket>/<worldName>/<encodedVersionId>.zip`
- temporary extracted world copies and cache `metadata.json` are not kept after a pull
- version-aware world sync is not supported without bucket versioning:
  - `blr world pull`
  - `blr world versions`
  - `blr world push`
  - `blr dev` project-world remote sync
- `blr dev` stays lenient about local world edits and uses `worlds/worlds.json` as the project truth instead of trying to infer remote freshness from local files alone
- `pushPolicy: processed` makes `blr world push` require and publish the exact current verified processed-world build on a separate remote channel

### `worldProcessors`

Optional ordered trusted processors that derive artifacts or staged mutations from an immutable world snapshot.

Example:

```json
{
  "worldProcessors": [
    {
      "id": "project-locations",
      "module": "./tooling/world/locations.ts",
      "export": "createLocationsProcessor",
      "sourceWorld": "Bedrock level",
      "capabilities": ["artifact", "transform"],
      "dependsOn": [],
      "inputPaths": ["world-data/Bedrock level/locations.source.json"],
      "outputRoot": "world-data/Bedrock level/generated/locations",
      "payloadFileNames": {
        "locations": "locations.json"
      },
      "runtimePointerPath": "world-data/Bedrock level/generated/locations/current.generated.json",
      "applyOn": {
        "dev": true,
        "build": true,
        "package": true,
        "check": true,
        "worldBuild": true,
        "worldPush": true
      }
    }
  ]
}
```

Fields:

- `id`: portable unique processor id
- `module`: explicit project-relative module or bare package export
- `export`: named factory export
- `sourceWorld`: authoritative selected authored world
- `capabilities`: any of `observer`, `artifact`, `transform`
- `dependsOn`: preceding processor ids whose results are provided as immutable dependencies
- `inputPaths`: declared project-relative logical input files
- `outputRoot`: required immutable-set root for artifact processors
- `payloadFileNames`: artifact id to relative payload filename map
- `runtimePointerPath`: optional generated `.json` or `.ts` pointer to the current immutable set. Prefer JSON in world-owned data directories; use TypeScript only when the consumer explicitly owns generated source code.
- `auditOutputPath`: optional audit output outside the runtime artifact set
- `applyOn`: intent switches for `dev`, `build`, `package`, `check`, `worldBuild`, and `worldPush`

Processor ids, input paths, and outputs are validated for portability and project containment. Output ownership cannot overlap across processors. See [World Processing](./world-processing.md) for source-snapshot, observation, cache, publication, and staged-mutation guarantees.

### `package`

Optional project-level packaging defaults.

Fields:

- `defaultTarget`: default package target used when `blr package` is run without a target
- `defaultTargets`: default package targets used when `blr package` is run without targets
- `world.format`: raw world package archive format for the `world` package target
- `world.layout`: raw world package archive entry layout for the `world` package target
- `assets.worldImage.enabled`: include generated 2D world image PNGs in the `assets` package target
- `assets.worldImage.dimension`: world dimension rendered for generated asset images
- `assets.worldImage.scale`: integer pixel scale used for generated asset images
- `assets.worldImage.fileName`: primary loaded-columns PNG file name used inside generated asset output
- `worldTemplate.include.behaviorPack`: include the behavior pack in package targets that embed staged packs
- `worldTemplate.include.resourcePack`: include the resource pack in package targets that embed staged packs

Supported package target values:

- `mctemplate`
- `mcworld`
- `mcaddon`
- `behavior-pack`
- `resource-pack`
- `world`
- `assets`

Supported `world.format` values:

- `tar.gz`
- `zip`
- `mcworld`

Supported `world.layout` values:

- `bedrock-root`: package world files at the archive root
- `com`: package world files under `worlds/world/`

Behavior:

- if `blr package <targets...>` is passed explicitly, those targets win
- if targets are omitted, `blr` uses `package.defaultTargets` when present
- if targets are omitted and `package.defaultTargets` is not set, `blr` uses `package.defaultTarget` when present
- if targets are omitted and no config default exists, `blr` uses `mctemplate`
- `world.format` defaults to `tar.gz`
- `world.layout` defaults to `bedrock-root`
- `world.format` controls the archive file type; `world.layout` controls the archive entry shape
- `worldTemplate.include.*` defaults follow project feature presence for `mctemplate`, `mcworld`, and `mcaddon`:
  - behavior pack present -> behavior pack included by default
  - resource pack present -> resource pack included by default
- `behavior-pack` and `resource-pack` produce standalone `.mcpack` files and ignore `worldTemplate.include.*`
- `behavior-pack` uses the BDS behavior-pack variant and keeps BDS-only script dependencies such as `@minecraft/server-net`
- `world` produces a raw world archive named `dist/packages/<worldName>-world.<format>` and ignores `worldTemplate.include.*`
- with `world.layout: "bedrock-root"`, raw world files are written at archive root, such as `db/CURRENT` and `levelname.txt`
- with `world.layout: "com"`, raw world files are written under `worlds/world/`, such as `worlds/world/db/CURRENT` and `worlds/world/levelname.txt`
- `assets` produces `dist/packages/assets.zip` with an `assets.json` manifest
- `assets.worldImage.enabled` defaults to `true`
- when `assets.worldImage.enabled` is `true`, `assets` reads the selected project world source and writes `worlds/<worldName>/<fileName>` plus sibling terrain, shade, full, and terrain audit files inside the archive
- generated world image PNGs read Bedrock LevelDB `Data3D` records for loaded-column coverage and biome tinting plus `SubChunkPrefix` records for terrain colors from a temporary copy of `<worldSourcePath>/db`
- the primary PNG is a loaded-columns image with opaque pixels where a known column exists
- the sibling variants are `<stem>.terrain.png` for top-down terrain colors, `<stem>.shade.png` for local-height-difference shading, and `<stem>.full.png` for terrain colors multiplied by shading
- the sibling audit is `<stem>.terrain.audit.json` for processed world bounds, block dimensions, image dimensions, actual top-column block counts, tint counts, fallback counts, and unknown-block counts
- `assets.worldImage.dimension` defaults to `overworld`
- `assets.worldImage.scale` defaults to `1`
- `assets.worldImage.fileName` defaults to `map.png`
- these defaults can be narrowed per run with:
  - `--include-behavior-pack`
  - `--include-resource-pack`
  - `--world-format`

### `runtime`

Optional overrides for the script build.

Fields:

- `entry`: override script entry file
- `outFile`: override the bundled script output path before it is synced into `dist/stage`
- `target`: override esbuild target
- `sourcemap`: override sourcemap behavior
- `externalModules`: override external Bedrock module list

Defaults if omitted:

- `entry`: inferred from `src/main.ts`, then `src/main.js`; left empty when neither exists
- `outFile`: `dist/scripts/main.js`
- `target`: `es2022`
- `sourcemap`: `true`
- `externalModules`:
  - `@minecraft/server`
  - `@minecraft/server-ui`
  - `@minecraft/server-admin`
  - `@minecraft/server-net`

Notes:

- projects without a runtime entry still build and stage pack content normally
- script bundling is skipped until a runtime entry exists
- runtime scripting requires a behavior pack to be present in the project
- runtime builds produce separate offline and BDS script bundles from the same authored entry
- direct `Link` calls imported from `@blurengine/bebe` are stripped from the offline bundle and kept in the BDS bundle
- `blr` injects and owns the BDS Link transport in the BDS bundle; generated projects should use `Link` without manually installing the transport
- dynamic Link usage such as assigning or destructuring `Link.event` or `Link.snapshot` fails the offline build with a clear error because `blr` cannot safely erase it

### `bebe`

Optional Bebe integration configuration.

Fields:

- `diagnostics.missingReferences.dev`: missing soft-reference severity during `blr dev`
- `diagnostics.missingReferences.build`: missing soft-reference severity during `blr build`
- `diagnostics.missingReferences.package`: missing soft-reference severity during `blr package`
- `diagnostics.missingReferences.check`: missing soft-reference severity during check-style pipelines
- `zoneEditor.dev`: inject the in-game Bebe zone editor runtime during `blr dev`
- `zoneEditor.package`: include the in-game Bebe zone editor runtime during `blr package`

Defaults if omitted:

- `diagnostics.missingReferences.dev`: `warn`
- `diagnostics.missingReferences.build`: `error`
- `diagnostics.missingReferences.package`: `error`
- `diagnostics.missingReferences.check`: `error`
- `zoneEditor.dev`: `true`
- `zoneEditor.package`: `false`

Notes:

- the zone editor injection is only available when the project-installed `@blurengine/bebe` exposes the internal editor runtime used by `blr`
- `blr dev` includes the editor by default so creators can use in-game tooling during development; the editor command uses the project namespace, for example `/<namespace>:zone`
- `blr dev` injects Bebe's internal audio player command when the project-installed `@blurengine/bebe` exposes it; the command uses the project namespace, for example `/<namespace>:audio`, `/<namespace>:audio reward.success`, or `/<namespace>:audio text "cue preview t120; @lead note.harp o4 l4 v80; c"`. The no-argument command opens a cue picker, and command-started playback can be cleared or replaced per player without changing production `Audio.play(...)` overlap behavior. Command playback shows an action bar visualisation when supported by Bebe, using the dev `audio.visuals.json` sidecar for source-aware loaded-cue layers when that sidecar is available.
- `blr package` excludes the editor by default so distributable packs do not accidentally ship editing tools
- setting `bebe.zoneEditor.package` to `true` intentionally packages the editor runtime

### `dev.watch`

Optional project watch configuration.

Fields:

- `paths`: project-relative glob-style path patterns watched by `blr dev`
- `debounceMs`: watcher debounce
- `scriptsEnabledByDefault`: default selection for `watch-scripts`
- `worldEnabledByDefault`: default selection for `watch-world`
- `allowlistEnabledByDefault`: default selection for `watch-allowlist`

Defaults if omitted:

- `src/**/*`
- `scriptsEnabledByDefault`: `true`
- `worldEnabledByDefault`: `false`
- `allowlistEnabledByDefault`: `true`

Notes:

- `watch-scripts` treats runtime source changes as rebuild-and-reload changes
- project-installed Bebe tooling can add asset source files and folders such as `zones.json`, `render-anchors.json`, and `audio/**/*.baud` to the `watch-scripts` surface
- `.test.*` files do not trigger rebuilds or reloads
- behavior-pack and resource-pack changes are not watched by default
- if behavior-pack or resource-pack paths are explicitly added to `dev.watch.paths`, they are rebuilt and resynced without sending `reload` to local-server
- `blr.config.json` and `package.json` are not watched by default because those changes usually need a fresh `dev` run rather than a live reload
- if you explicitly add `blr.config.json` or `package.json` to `dev.watch.paths`, `blr` prints a restart notice and skips the reload

### `dev.localDeploy`

Project-level local deploy behavior.

Fields:

- `enabledByDefault`: whether `local-deploy` starts selected by default
- `copy.behaviorPack`: deploy the behavior pack during `local-deploy`
- `copy.resourcePack`: deploy the resource pack during `local-deploy`

Defaults if omitted:

- `enabledByDefault`: `false`
- `copy.behaviorPack`: follows project feature presence
- `copy.resourcePack`: follows project feature presence

Notes:

- `blr dev` uses these values directly during its default config-driven mode
- these settings control pack deployment only
- they do not affect whether the `local-deploy` action itself is selected
- per-run CLI overrides:
  - `--local-deploy-behavior-pack`
  - `--local-deploy-resource-pack`

### `dev.localServer`

Project-level local server behavior.

Fields:

- `enabledByDefault`: whether `local-server` starts selected by default
- `worldName`: active BDS world name
- `worldSourcePath`: project-owned raw world source path
- `restartOnWorldChange`: restart/reset server world when the project world source changes
- `compactScriptingLogs`: remove extra blank lines emitted after BDS scripting log entries
- `copy.behaviorPack`: sync the behavior pack into the provisioned local server
- `copy.resourcePack`: sync the resource pack into the provisioned local server
- `attach.behaviorPack`: attach the behavior pack in `world_behavior_packs.json`
- `attach.resourcePack`: attach the resource pack in `world_resource_packs.json`
- `allowlist`: optional XUID list when no `server/allowlist.json` file exists
- `operators`: optional XUID list when no `server/permissions.json` file exists
- `defaultPermissionLevel`: server default permission level
- `gamemode`: server default gamemode
- `link.enabled`: start the local Link bridge server when `local-server` is active
- `link.host`: host interface for the local Link bridge server
- `link.port`: port for the local Link bridge server
- `link.dashboard.enabled`: expose the built-in Link dashboard from the local Link bridge server
- `worldSync.projectWorldMode`: `prompt | auto | manual`
- `worldSync.runtimeWorldMode`: `prompt | preserve | replace | backup`

Defaults if omitted:

- `enabledByDefault`: `true`
- `worldName`: `<world-name>`
- `worldSourcePath`: `worlds/<worldName>`
- `restartOnWorldChange`: `true`
- `compactScriptingLogs`: `true`
- `copy.behaviorPack`: follows project feature presence
- `copy.resourcePack`: follows project feature presence
- `attach.behaviorPack`: follows project feature presence
- `attach.resourcePack`: follows project feature presence
- `defaultPermissionLevel`: `operator`
- `gamemode`: `creative`
- `link.enabled`: `true`
- `link.host`: `localhost`
- `link.port`: `19144`
- `link.dashboard.enabled`: `true`
- `worldSync.projectWorldMode`: `prompt`
- `worldSync.runtimeWorldMode`: `prompt`

Notes:

- `blr dev` uses these values directly during its default config-driven mode
- `blr create` does not generate an empty world placeholder
- world-aware commands such as `watch-world`, `package mctemplate`, and `package mcworld` require that path to contain a real Bedrock world with a `db/` directory
- `blr dev --world <worldName>` and `blr package --world <worldName>` can override the configured active world for a single run
- `blr world use <worldName>` updates the configured active world and keeps the default `worlds/<worldName>` source-path convention unless the project has an explicit custom `worldSourcePath`
- `compactScriptingLogs` only changes terminal output from the managed local server; BDS content-log settings remain enabled
- `copy.*` controls whether the current project pack types are copied into the runtime server
- `attach.*` controls whether the current project pack ids are written into world hook files
- `link.*` controls only the local Link bridge server; if disabled or unavailable, BDS Link calls remain unavailable instead of blocking local-server startup
- when `link.dashboard.enabled` is `true`, the Link server root URL serves a built-in dashboard backed by the same Link API
- `Link.event(...)` and `Link.on(...)` own their availability checks, so authored code should call them directly; response flows should be handled as separate inbound events with `Link.on(...)`
- projects own authored Link event names, payloads, and gameplay behavior; `link.*` controls the local bridge and built-in dashboard but does not define a project event schema
- Bebe/`blr` own built-in Link smoke behavior such as `bebe.link.ready`, while the dashboard defaults to a generic `project.message` send event
- the Link bridge assigns fixed-length base64 UUIDv7 event ids for replay and dedupe and exposes them through `event.meta`
- if `server/server.properties` exists, `blr` overlays its authored properties onto the runtime BDS `server.properties` file before forcing the managed `level-name`, `allow-list`, permission, gamemode, and content-log settings needed for `blr dev`
- if a pack type is disabled for copy or attach, `blr` removes only this project's corresponding staged/runtime output and preserves unrelated existing world pack entries
- `worldSync.projectWorldMode` controls how `blr dev` handles remote project-world updates for versioned S3 worlds:
  - `prompt`: prompt when a newer remote world exists, and prompt or fail when a required pull is needed
  - `auto`: pull automatically when reconciliation is needed
  - `manual`: never pull automatically
- `worldSync.runtimeWorldMode` controls how `blr dev` handles replacing the runtime BDS world from the project world:
  - `prompt`: ask before replacing an existing runtime world when the project source changed since the last runtime seed
  - `preserve`: keep the existing runtime world
  - `replace`: replace the runtime world automatically from the project world before startup
  - `backup`: move the existing runtime world into `worlds_backups/` and then replace it before startup
- runtime-world replacement and backup only happen before BDS starts; `blr` does not modify a running server world
- the same `runtimeWorldMode` policy applies when development world processors produce the world that BDS runs; `replace` reseeds that processed world on each `blr dev` startup, while script-only hot reloads preserve the running world
- `watch-world` starts after startup reconciliation and captures runtime world state back into the project source
- `watch-allowlist` captures both retained runtime server-state files:
  - `allowlist.json`
  - `permissions.json`
- optional newer-remote prompts can be silenced for 24 hours on a per-world basis
- per-run CLI overrides:
  - `--local-server-behavior-pack`
  - `--local-server-resource-pack`
  - `--attach-behavior-pack`
  - `--attach-resource-pack`
  - `--compact-scripting-logs`

## Inferred State

`blr` intentionally infers the rest from the project:

- project features
  - `behavior_packs/*/manifest.json` -> behavior-pack feature enabled
  - `resource_packs/*/manifest.json` -> resource-pack feature enabled
  - `src/main.ts`, `src/main.js`, or explicit `runtime.entry` -> scripting feature enabled
  - scripting requires a behavior pack
  - a project must contain at least one pack manifest
- `package.json`
  - package name
  - package version
  - package manager
- `behavior_packs/*/manifest.json`
  - pack directory
  - header UUID/version
  - script module UUID
- `resource_packs/*/manifest.json`
  - pack directory
  - header UUID/version
- source conventions
  - entrypoint
  - output path defaults
  - staged build output under `dist/stage`

## Environment Variables

Config-backed overrides:

- supported `blr.config.json` fields can be overridden with `BLR_` environment variables
- naming rule:
  - take the config path
  - uppercase each segment exactly as written
  - join the segments with a single underscore
  - do not split camelCase into separate words
- examples:
  - `namespace` -> `BLR_NAMESPACE`
  - `cache.retentionDays` -> `BLR_CACHE_RETENTIONDAYS`
  - `minecraft.channel` -> `BLR_MINECRAFT_CHANNEL`
  - `minecraft.targetVersion` -> `BLR_MINECRAFT_TARGETVERSION`
  - `bebe.zoneEditor.dev` -> `BLR_BEBE_ZONEEDITOR_DEV`
  - `bebe.zoneEditor.package` -> `BLR_BEBE_ZONEEDITOR_PACKAGE`
  - `dev.localServer.worldName` -> `BLR_DEV_LOCALSERVER_WORLDNAME`
  - `dev.localServer.compactScriptingLogs` -> `BLR_DEV_LOCALSERVER_COMPACTSCRIPTINGLOGS`
  - `dev.localServer.link.enabled` -> `BLR_DEV_LOCALSERVER_LINK_ENABLED`
  - `dev.localServer.link.host` -> `BLR_DEV_LOCALSERVER_LINK_HOST`
  - `dev.localServer.link.port` -> `BLR_DEV_LOCALSERVER_LINK_PORT`
  - `dev.localServer.link.dashboard.enabled` -> `BLR_DEV_LOCALSERVER_LINK_DASHBOARD_ENABLED`
  - `dev.localServer.worldSync.projectWorldMode` -> `BLR_DEV_LOCALSERVER_WORLDSYNC_PROJECTWORLDMODE`
  - `dev.localServer.worldSync.runtimeWorldMode` -> `BLR_DEV_LOCALSERVER_WORLDSYNC_RUNTIMEWORLDMODE`
  - `dev.localDeploy.copy.behaviorPack` -> `BLR_DEV_LOCALDEPLOY_COPY_BEHAVIORPACK`
  - `dev.localServer.attach.resourcePack` -> `BLR_DEV_LOCALSERVER_ATTACH_RESOURCEPACK`
  - `package.worldTemplate.include.behaviorPack` -> `BLR_PACKAGE_WORLDTEMPLATE_INCLUDE_BEHAVIORPACK`
  - `world.s3.keyPrefix` -> `BLR_WORLD_S3_KEYPREFIX`
  - `package.defaultTarget` -> `BLR_PACKAGE_DEFAULTTARGET`
  - `package.defaultTargets` -> `BLR_PACKAGE_DEFAULTTARGETS`
  - `package.world.format` -> `BLR_PACKAGE_WORLD_FORMAT`
  - `package.world.layout` -> `BLR_PACKAGE_WORLD_LAYOUT`
  - `package.assets.worldImage.enabled` -> `BLR_PACKAGE_ASSETS_WORLDIMAGE_ENABLED`
  - `package.assets.worldImage.dimension` -> `BLR_PACKAGE_ASSETS_WORLDIMAGE_DIMENSION`
  - `package.assets.worldImage.scale` -> `BLR_PACKAGE_ASSETS_WORLDIMAGE_SCALE`
  - `package.assets.worldImage.fileName` -> `BLR_PACKAGE_ASSETS_WORLDIMAGE_FILENAME`
- array fields accept comma-separated or newline-separated values
- invalid boolean or numeric env values fail fast instead of silently falling back

Machine-local overrides:

- `BLR_MACHINE_LOCALSERVER_BDSVERSION`
- `BLR_MACHINE_LOCALSERVER_BDSPLATFORM`
- `BLR_MACHINE_LOCALSERVER_BDSCACHEDIRECTORY`
- `BLR_MACHINE_LOCALSERVER_BDSSERVERDIRECTORY`
- `BLR_MACHINE_LOCALDEPLOY_MINECRAFTPRODUCT`
- `BLR_MACHINE_LOCALDEPLOY_MINECRAFTDEVELOPMENTPATH`
- `BLR_MACHINE_DEBUG`
- `BLR_WORLD_ACTOR`

S3 credential and SDK variables commonly used in `.env.local`:

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_SESSION_TOKEN`
- `AWS_REGION`
- `AWS_DEFAULT_REGION`
- `AWS_PROFILE`

Security notes:

- keep secrets in `.env.local`, not in `blr.config.json`
- generated projects ignore `.env.local` by default
- `blr` loads `.env.local` without overriding environment variables that are already set by the shell or CI
- world names from config, env, and CLI are validated before they are used as local world-source paths or BDS world names
- `runtime.entry`, `runtime.outFile`, `dev.localServer.worldSourcePath`, and `dev.watch.paths` are validated to stay within the project-owned path surface

## Built-In Machine Defaults

If neither CLI flags nor environment variables override them, `blr` uses:

- Minecraft product: `auto`
- Minecraft development path: auto-detected by deploy logic when possible
  - on Windows, `auto` currently checks:
    - for `minecraft.channel = stable`:
      - `%APPDATA%/Minecraft Bedrock/Users/Shared/games/com.mojang`
      - `%LOCALAPPDATA%/Packages/Microsoft.MinecraftUWP_8wekyb3d8bbwe/LocalState/games/com.mojang`
      - `%APPDATA%/Minecraft Bedrock Preview/Users/Shared/games/com.mojang`
      - `%LOCALAPPDATA%/Packages/Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe/LocalState/games/com.mojang`
    - for `minecraft.channel = preview`:
      - `%APPDATA%/Minecraft Bedrock Preview/Users/Shared/games/com.mojang`
      - `%LOCALAPPDATA%/Packages/Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe/LocalState/games/com.mojang`
      - `%APPDATA%/Minecraft Bedrock/Users/Shared/games/com.mojang`
      - `%LOCALAPPDATA%/Packages/Microsoft.MinecraftUWP_8wekyb3d8bbwe/LocalState/games/com.mojang`
- BDS version: `1.26.0.2`
- when `minecraft.targetVersion` is set, that becomes the default BDS version before machine-local overrides are considered
- BDS platform: `auto`
- BDS cache directory: `.blr/cache/bds`
- BDS server directory template: `.blr/bds/{version}/server`
- Debug logging: disabled
- World lock actor label: system username, or `BLR_WORLD_ACTOR` when set

## Override Precedence

For config-backed project values:

1. explicit CLI flags or command arguments
2. `BLR_` environment variables
3. `blr.config.json`
4. built-in defaults

For machine-local runtime values:

1. CLI flags
2. machine-local `BLR_*` environment variables
3. built-in defaults

`blr.config.json` is not part of that precedence chain for machine-local overrides.

For `blr upgrade` managed AGENTS refresh:

1. CLI `--refresh-agents`
2. `blr.config.json -> upgrade.refreshAgents`
3. built-in default `true`

For `blr upgrade` dependency baseline refresh:

1. CLI `--refresh-dependencies`
2. `blr.config.json -> upgrade.refreshDependencies`
3. built-in default `true`
