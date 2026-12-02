#!/usr/bin/env node
import { Command, InvalidOptionArgumentError } from "commander";
import { startProjectCacheSession } from "./cache-session.js";
import { runAudioConvertCommand } from "./commands/audio.js";
import { runBuildCommand } from "./commands/build.js";
import { runCleanCommand } from "./commands/clean.js";
import { runCreateCommand } from "./commands/create.js";
import { runDevCommand } from "./commands/dev.js";
import {
    runMinecraftCheckCommand,
    runMinecraftUpdateCommand,
} from "./commands/minecraft.js";
import { runPackageCommand } from "./commands/package.js";
import { formatSupportedPackageTargets } from "./package-targets.js";
import {
    resolveSystemOutputFormat,
    runSystemDoctorCommand,
    runSystemInfoCommand,
} from "./commands/system.js";
import { runUpgradeCommand } from "./commands/upgrade.js";
import {
    runWorldCaptureCommand,
    runWorldBuildCommand,
    runWorldImageCommand,
    runWorldLevelDatDiffCommand,
    runWorldLevelDatEditCommand,
    runWorldLevelDatDumpCommand,
    runWorldListCommand,
    runWorldLockCommand,
    runWorldPullCommand,
    runWorldPushCommand,
    runWorldStatusCommand,
    runWorldUnlockCommand,
    runWorldUseCommand,
    runWorldVersionsCommand,
    type WorldBuildCommandOptions,
} from "./commands/world.js";
import { isPromptCancelledError } from "./prompt.js";

function parseOptionalBoolean(value: string | boolean | undefined): boolean {
    if (value === undefined || value === true) return true;
    if (typeof value === "boolean") return value;
    const normalized = value.trim().toLowerCase();
    if (
        normalized === "true" ||
        normalized === "1" ||
        normalized === "yes" ||
        normalized === "on"
    ) {
        return true;
    }
    if (
        normalized === "false" ||
        normalized === "0" ||
        normalized === "no" ||
        normalized === "off"
    ) {
        return false;
    }
    throw new InvalidOptionArgumentError(
        `Expected boolean value for option, received "${value}". Use true or false.`,
    );
}

function parseLevelDatDumpFormat(value: string): "simplified" | "typed" {
    const normalized = value.trim().toLowerCase();
    if (normalized === "simplified" || normalized === "typed") {
        return normalized;
    }

    throw new InvalidOptionArgumentError(
        `Expected level.dat dump format to be "simplified" or "typed", received "${value}".`,
    );
}

function parseLevelDatDiffFormat(value: string): "text" | "json" {
    const normalized = value.trim().toLowerCase();
    if (normalized === "text" || normalized === "json") {
        return normalized;
    }

    throw new InvalidOptionArgumentError(
        `Expected level.dat diff format to be "text" or "json", received "${value}".`,
    );
}

function parsePositiveInteger(value: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new InvalidOptionArgumentError(
            `Expected a positive integer, received "${value}".`,
        );
    }

    return parsed;
}

function parsePositiveNumber(value: string): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new InvalidOptionArgumentError(
            `Expected a positive number, received "${value}".`,
        );
    }

    return parsed;
}

async function main(): Promise<void> {
    const program = new Command();

    program.name("blr").description("BlurEngine project CLI");
    program.showHelpAfterError();

    program.hook("preAction", async (_program, action) => {
        const name = action.name();
        const options = action.opts();
        if (
            action.parent?.name() === "system" ||
            ["create", "check", "list", "status", "versions", "diff"].includes(
                name,
            ) ||
            (name === "dump" && !options.output) ||
            (name === "upgrade" && options.dryRun)
        )
            return;
        try {
            await startProjectCacheSession(
                process.cwd(),
                !options.check && !options.dryRun,
            );
        } catch (error) {
            console.warn(
                "[cache] Could not start cache maintenance:",
                error instanceof Error ? error.message : String(error),
            );
        }
    });

    program
        .command("create")
        .description("Scaffold a new BlurEngine project.")
        .argument("[projectName]", "Name of the project directory to create")
        .option("--namespace <namespace>", "Required project namespace")
        .option("--package-manager <packageManager>", "npm | pnpm | yarn | bun")
        .option(
            "--behavior-pack [enabled]",
            "Generate or skip the behavior pack scaffold (default: true when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--resource-pack [enabled]",
            "Generate or skip the resource pack scaffold (default: true when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--scripts [enabled]",
            "Generate or skip scripting source and behavior-pack script setup (default: true when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--bebe [enabled]",
            "Generate or skip @blurengine/bebe scaffolding when scripting is enabled (default: true when omitted)",
            parseOptionalBoolean,
        )
        .option("--language <language>", "ts | js")
        .option("--yes", "Skip prompts and require flags/arguments", false)
        .option("--force", "Replace existing non-empty target directory", false)
        .option("--install", "Install dependencies after scaffolding")
        .option("--no-install", "Skip dependency installation")
        .option(
            "--local-deps",
            "Use local file: dependencies when the generated project sits inside a compatible BlurEngine workspace",
            false,
        )
        .action(
            async (
                projectName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runCreateCommand(projectName, opts as any);
            },
        );

    program
        .command("dev")
        .description(
            "Run the config-driven or interactive development workflow.",
        )
        .option(
            "-i, --interactive [enabled]",
            "Force or disable the interactive checklist (default: false when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--local-deploy [enabled]",
            "Enable or disable local deployment step (falls back to config when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--local-deploy-behavior-pack [enabled]",
            "Enable or disable behavior-pack deployment for this run",
            parseOptionalBoolean,
        )
        .option(
            "--local-deploy-resource-pack [enabled]",
            "Enable or disable resource-pack deployment for this run",
            parseOptionalBoolean,
        )
        .option(
            "--local-server [enabled]",
            "Enable or disable local server step (falls back to config when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--local-server-behavior-pack [enabled]",
            "Enable or disable behavior-pack sync into the local server for this run",
            parseOptionalBoolean,
        )
        .option(
            "--local-server-resource-pack [enabled]",
            "Enable or disable resource-pack sync into the local server for this run",
            parseOptionalBoolean,
        )
        .option(
            "--attach-behavior-pack [enabled]",
            "Enable or disable behavior-pack attachment in local-server world pack hooks for this run",
            parseOptionalBoolean,
        )
        .option(
            "--attach-resource-pack [enabled]",
            "Enable or disable resource-pack attachment in local-server world pack hooks for this run",
            parseOptionalBoolean,
        )
        .option(
            "--watch [enabled]",
            "Enable or disable watch mode (default: true when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--watch-scripts [enabled]",
            "Enable or disable source/packs watch and rebuild-reload behavior",
            parseOptionalBoolean,
        )
        .option(
            "--watch-world [enabled]",
            "Enable or disable runtime world capture back into the project world source",
            parseOptionalBoolean,
        )
        .option(
            "--watch-allowlist [enabled]",
            "Enable or disable runtime server-state capture back into project state",
            parseOptionalBoolean,
        )
        .option(
            "--production [enabled]",
            "Enable or disable production bundling (default: false when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--minecraft-product <product>",
            "Override local deploy target: BedrockUWP | PreviewUWP | BedrockGDK | PreviewGDK | Custom | auto",
        )
        .option(
            "--minecraft-development-path <path>",
            "Override local deploy root for this run",
        )
        .option(
            "--bds-version <version>",
            "Override the BDS version for this run",
        )
        .option(
            "--bds-platform <platform>",
            "Override BDS platform: win | linux | auto",
        )
        .option(
            "--bds-cache-dir <path>",
            "Override BDS cache directory for this run",
        )
        .option(
            "--bds-server-dir <path>",
            "Override BDS server directory for this run",
        )
        .option(
            "--world <worldName>",
            "Override the active world for this dev run",
        )
        .option(
            "--restart-on-world-change [enabled]",
            "Enable or disable full server restart when the project world source changes",
            parseOptionalBoolean,
        )
        .option(
            "--compact-scripting-logs [enabled]",
            "Enable or disable compacting extra blank lines after BDS scripting logs",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for dev lifecycle activity",
            parseOptionalBoolean,
        )
        .action(async (opts: Record<string, unknown>) => {
            await runDevCommand(opts as any);
        });

    program
        .command("build")
        .description("Run one-shot build tasks.")
        .option(
            "--production [enabled]",
            "Enable or disable production bundling (default: false when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--local-deploy [enabled]",
            "Enable or disable local deployment after build (default: false when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--local-deploy-behavior-pack [enabled]",
            "Enable or disable behavior-pack deployment for this run",
            parseOptionalBoolean,
        )
        .option(
            "--local-deploy-resource-pack [enabled]",
            "Enable or disable resource-pack deployment for this run",
            parseOptionalBoolean,
        )
        .option(
            "--minecraft-product <product>",
            "Override local deploy target: BedrockUWP | PreviewUWP | BedrockGDK | PreviewGDK | Custom | auto",
        )
        .option(
            "--minecraft-development-path <path>",
            "Override local deploy root for this run",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for build/deploy activity",
            parseOptionalBoolean,
        )
        .action(async (opts: Record<string, unknown>) => {
            await runBuildCommand(opts as any);
        });

    program
        .command("package")
        .description("Produce distributable project artifacts.")
        .argument(
            "[targets...]",
            `Packaging targets. Supported: ${formatSupportedPackageTargets()}`,
        )
        .option(
            "--production [enabled]",
            "Enable or disable production bundling before packaging (default: false when omitted)",
            parseOptionalBoolean,
        )
        .option(
            "--world <worldName>",
            "Override the active world for this packaging run",
        )
        .option(
            "--world-format <format>",
            "Override the raw world package format: tar.gz | zip | mcworld",
        )
        .option(
            "--include-behavior-pack [enabled]",
            "Enable or disable behavior-pack inclusion for this packaging run",
            parseOptionalBoolean,
        )
        .option(
            "--include-resource-pack [enabled]",
            "Enable or disable resource-pack inclusion for this packaging run",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for packaging activity",
            parseOptionalBoolean,
        )
        .action(async (targets: string[], opts: Record<string, unknown>) => {
            await runPackageCommand(targets, opts as any);
        });

    const minecraft = program
        .command("minecraft")
        .description(
            "Manage project Minecraft target-version convenience workflows.",
        );

    const audio = program
        .command("audio")
        .description("Manage project BAUD audio sources.");

    audio
        .command("convert")
        .description("Convert a MIDI file into a BAUD source file.")
        .argument("<input>", "Path to a .mid or .midi file")
        .option("--cue <cueId>", "BAUD cue id. Defaults to the input filename.")
        .option(
            "--out <path>",
            "Project-relative .baud output path under audio/.",
        )
        .option(
            "--sound <soundId>",
            "Minecraft sound id override for generated melodic BAUD layers.",
        )
        .option(
            "--profile <profile>",
            "MIDI playback profile: minecraft, compact, or raw.",
        )
        .option(
            "--max-simultaneous <count>",
            "Override maximum same-tick note starts for MIDI conversion.",
            parsePositiveNumber,
        )
        .option(
            "--max-pressure <weight>",
            "Override same-tick weighted pressure budget for MIDI conversion.",
            parsePositiveNumber,
        )
        .option(
            "--low-bass-pitch <midiKey>",
            "Override the MIDI key below which bass is treated as dense low bass.",
            parsePositiveInteger,
        )
        .option(
            "--low-bass-gap <ticks>",
            "Override minimum tick gap for dense low-bass MIDI starts.",
            parsePositiveNumber,
        )
        .option(
            "--tempo <bpm>",
            "Override output BAUD tempo.",
            parsePositiveInteger,
        )
        .action(async (input: string, opts: Record<string, unknown>) => {
            await runAudioConvertCommand(input, opts as any);
        });

    const system = program
        .command("system")
        .description(
            "Print safe support diagnostics about the current CLI environment and project.",
        );

    system
        .command("info")
        .description(
            "Print safe environment and project context details for support reports.",
        )
        .option(
            "--format <format>",
            "text | json | markdown",
            resolveSystemOutputFormat,
        )
        .option(
            "--include-paths [enabled]",
            "Include redacted filesystem paths in the output",
            parseOptionalBoolean,
        )
        .option(
            "--include-remote [enabled]",
            "Include remote world backend coordinates when available",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for system diagnostics",
            parseOptionalBoolean,
        )
        .action(async (opts: Record<string, unknown>) => {
            await runSystemInfoCommand(opts as any);
        });

    system
        .command("doctor")
        .description(
            "Run project diagnostics and report actionable warnings or failures.",
        )
        .option(
            "--format <format>",
            "text | json | markdown",
            resolveSystemOutputFormat,
        )
        .option(
            "--include-paths [enabled]",
            "Include redacted filesystem paths in the output",
            parseOptionalBoolean,
        )
        .option(
            "--include-remote [enabled]",
            "Include remote world backend coordinates when available",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for system diagnostics",
            parseOptionalBoolean,
        )
        .action(async (opts: Record<string, unknown>) => {
            await runSystemDoctorCommand(opts as any);
        });

    minecraft
        .command("check")
        .description(
            "Check the configured targetVersion against the latest Bedrock dedicated-server version for the current channel.",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for Minecraft version checks",
            parseOptionalBoolean,
        )
        .action(async (opts: Record<string, unknown>) => {
            await runMinecraftCheckCommand(opts as any);
        });

    minecraft
        .command("update")
        .description(
            "Update minecraft.targetVersion to the latest Bedrock dedicated-server version for the current channel.",
        )
        .option("--yes", "Apply the update without confirmation", false)
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for Minecraft version checks",
            parseOptionalBoolean,
        )
        .action(async (opts: Record<string, unknown>) => {
            await runMinecraftUpdateCommand(opts as any);
        });

    const world = program
        .command("world")
        .description("Manage project world sources and remote backends.");
    const worldLevelDat = world
        .command("level-dat")
        .description(
            "Inspect, edit, and compare Bedrock level.dat data for a project world or explicit file path.",
        );

    world
        .command("build")
        .description(
            "Build or verify a content-addressed processed world without modifying its authored source.",
        )
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--check",
            "Verify that processed artifacts and world lineage are current without project writes",
            false,
        )
        .option(
            "--dry-run",
            "Alias for --check; compute and validate without project writes",
            false,
        )
        .option(
            "--processor <id...>",
            "Run only the selected processor ids and their declared dependencies",
        )
        .option(
            "--audit",
            "Write configured processor audit reports during a successful build",
            false,
        )
        .option(
            "--output <path>",
            "Also copy the verified processed world to a new explicit directory",
        )
        .option("--json", "Print the processed-world result as JSON", false)
        .action(
            async (
                worldName: string | undefined,
                opts: WorldBuildCommandOptions,
            ) => {
                await runWorldBuildCommand(worldName, opts);
            },
        );

    world
        .command("use")
        .description("Set the active project world in blr.config.json.")
        .argument(
            "[worldName]",
            "World name. If omitted, blr prompts interactively when possible and otherwise falls back to dev.localServer.worldName",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldUseCommand(worldName, opts as any);
            },
        );

    world
        .command("list")
        .description("List remote worlds from the configured S3 backend.")
        .option(
            "--json [enabled]",
            "Print JSON output for scripting",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(async (opts: Record<string, unknown>) => {
            await runWorldListCommand(opts as any);
        });

    world
        .command("status")
        .description(
            "Describe the configured project world source and remote backend status.",
        )
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldStatusCommand(worldName, opts as any);
            },
        );

    world
        .command("image")
        .description("Export a top-down 2D PNG image from a project world.")
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--output <path>",
            "Primary loaded-columns PNG path. Terrain, shade, and full variants use the same stem.",
        )
        .option(
            "--dimension <dimension>",
            "World dimension to render: overworld | nether | end",
        )
        .option(
            "--scale <scale>",
            "Integer pixel scale applied to each world column",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world image export activity",
            parseOptionalBoolean,
        )
        .option("--timings", "Print world image export timing checkpoints")
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldImageCommand(worldName, opts as any);
            },
        );

    world
        .command("versions")
        .description(
            "List remote object versions for the selected world when bucket versioning is enabled.",
        )
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--json [enabled]",
            "Print JSON output for scripting",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldVersionsCommand(worldName, opts as any);
            },
        );

    worldLevelDat
        .command("edit")
        .description("Interactively edit scalar Bedrock level.dat fields.")
        .argument(
            "[worldName]",
            "World name or path to a world directory/level.dat file. Defaults to dev.localServer.worldName",
        )
        .option(
            "--path <path>",
            "Read level.dat from a world directory or explicit level.dat path",
        )
        .option(
            "--backup [enabled]",
            "Create or skip a backup before saving changes (default: true)",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world level.dat activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldLevelDatEditCommand(worldName, opts as any);
            },
        );

    worldLevelDat
        .command("dump")
        .description("Dump Bedrock level.dat data as JSON for debugging.")
        .argument(
            "[worldName]",
            "World name or path to a world directory/level.dat file. Defaults to dev.localServer.worldName",
        )
        .option(
            "--path <path>",
            "Read level.dat from a world directory or explicit level.dat path",
        )
        .option(
            "--format <format>",
            "simplified | typed",
            parseLevelDatDumpFormat,
        )
        .option(
            "--output <path>",
            "Write the JSON dump to a file instead of stdout",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world level.dat activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldLevelDatDumpCommand(worldName, opts as any);
            },
        );

    worldLevelDat
        .command("diff")
        .description(
            "Compare two Bedrock level.dat inputs for debugging convenience.",
        )
        .argument(
            "[leftTarget]",
            "World name or path to a world directory/.dat file for the left side. Defaults to dev.localServer.worldName",
        )
        .argument(
            "[rightTarget]",
            "World name or path to a world directory/.dat file for the right side",
        )
        .option(
            "--against <path>",
            "Optional alternate way to provide the right-side world name or path",
        )
        .option(
            "--path <path>",
            "Read the left-side level.dat from a world directory or explicit .dat path",
        )
        .option("--format <format>", "text | json", parseLevelDatDiffFormat)
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world level.dat activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                leftTarget: string | undefined,
                rightTarget: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldLevelDatDiffCommand(
                    leftTarget,
                    rightTarget,
                    opts as any,
                );
            },
        );

    world
        .command("pull")
        .description(
            "Pull a versioned remote world from the configured S3 backend into the project world source.",
        )
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--lock [enabled]",
            "Acquire or skip the remote lock while pulling (default: true)",
            parseOptionalBoolean,
        )
        .option(
            "--force-lock [enabled]",
            "Steal the remote world lock when necessary",
            parseOptionalBoolean,
        )
        .option(
            "--reason <reason>",
            "Optional lock reason recorded in remote lock metadata",
        )
        .option(
            "--version-id <versionId>",
            "Pull a specific remote object version when bucket versioning is enabled",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldPullCommand(worldName, opts as any);
            },
        );

    world
        .command("capture")
        .description(
            "Capture the current runtime BDS world into the project world source.",
        )
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--force [enabled]",
            "Replace the existing project world source when it is already populated",
            parseOptionalBoolean,
        )
        .option(
            "--bds-version <version>",
            "Override the BDS version for this run",
        )
        .option(
            "--bds-platform <platform>",
            "Override BDS platform: win | linux | auto",
        )
        .option(
            "--bds-cache-dir <path>",
            "Override BDS cache directory for this run",
        )
        .option(
            "--bds-server-dir <path>",
            "Override BDS server directory for this run",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldCaptureCommand(worldName, opts as any);
            },
        );

    world
        .command("push")
        .description(
            "Push the project world source to the configured versioned S3 backend.",
        )
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--unlock [enabled]",
            "Release the remote lock after a successful push (default: true)",
            parseOptionalBoolean,
        )
        .option(
            "--force-lock [enabled]",
            "Steal the remote world lock when necessary",
            parseOptionalBoolean,
        )
        .option(
            "--reason <reason>",
            "Optional lock reason recorded in remote lock metadata",
        )
        .option(
            "--channel <channel>",
            "World publication channel: authored or processed (defaults to world.pushPolicy)",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldPushCommand(worldName, opts as any);
            },
        );

    world
        .command("lock")
        .description(
            "Acquire the remote world lock without transferring world data.",
        )
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--force [enabled]",
            "Force lock acquisition when another actor currently holds the lock",
            parseOptionalBoolean,
        )
        .option(
            "--ttl-seconds <seconds>",
            "Override the remote lock TTL for this run",
        )
        .option(
            "--reason <reason>",
            "Optional lock reason recorded in remote lock metadata",
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldLockCommand(worldName, opts as any);
            },
        );

    world
        .command("unlock")
        .description("Release the remote world lock.")
        .argument(
            "[worldName]",
            "World name. Defaults to dev.localServer.worldName",
        )
        .option(
            "--force [enabled]",
            "Force unlock even when another actor currently owns the lock",
            parseOptionalBoolean,
        )
        .option(
            "--debug [enabled]",
            "Enable or disable debug logs for world backend activity",
            parseOptionalBoolean,
        )
        .action(
            async (
                worldName: string | undefined,
                opts: Record<string, unknown>,
            ) => {
                await runWorldUnlockCommand(worldName, opts as any);
            },
        );

    program
        .command("clean")
        .description("Run one-shot clean tasks.")
        .action(async () => {
            await runCleanCommand();
        });

    program
        .command("upgrade")
        .description("Upgrade project dependencies.")
        .option(
            "--dry-run [enabled]",
            "Preview changes only",
            parseOptionalBoolean,
        )
        .option(
            "--refresh-dependencies [enabled]",
            "Enable or disable dependency baseline refresh for this run",
            parseOptionalBoolean,
        )
        .option(
            "--refresh-agents [enabled]",
            "Enable or disable managed AGENTS.md refresh for this run",
            parseOptionalBoolean,
        )
        .action(
            async (opts: {
                dryRun?: boolean;
                refreshDependencies?: boolean;
                refreshAgents?: boolean;
            }) => {
                await runUpgradeCommand(opts);
            },
        );

    await program.parseAsync(process.argv);
}

main().catch((error: unknown) => {
    if (isPromptCancelledError(error)) {
        process.exit(130);
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
});
