#!/usr/bin/env node
import { Command } from "commander";
import ora from "ora";
import chalk from "chalk";
import { IntercomClient } from "./intercom.js";
import { HelpNestClient } from "./helpnest.js";
import { transformCollection, transformArticle } from "./transform.js";
import type {
  IntercomCollection,
  MigrationResult,
} from "./types.js";

const program = new Command();

program
  .name("helpnest-intercom")
  .version("0.1.0")
  .description("Migrate Intercom Articles to HelpNest");

program
  .command("migrate", { isDefault: true })
  .description("Fetch content from Intercom and import it into HelpNest")
  .option(
    "--intercom-token <token>",
    "Intercom Access Token",
    process.env["INTERCOM_ACCESS_TOKEN"]
  )
  .option(
    "--helpnest-url <url>",
    "HelpNest base URL",
    process.env["HELPNEST_URL"] ?? "http://localhost:3000"
  )
  .option(
    "--helpnest-key <key>",
    "HelpNest API key",
    process.env["HELPNEST_API_KEY"]
  )
  .option("--dry-run", "Print what would be migrated without making API calls")
  .option("--collections-only", "Migrate collections only, skip articles")
  .option(
    "--state <state>",
    "Intercom article state to migrate (published|draft|all)",
    "published"
  )
  .action(async (opts: {
    intercomToken?: string;
    helpnestUrl: string;
    helpnestKey?: string;
    dryRun?: boolean;
    collectionsOnly?: boolean;
    state: string;
  }) => {
    // ------------------------------------------------------------------
    // 1. Validate required options
    // ------------------------------------------------------------------
    const errors: string[] = [];

    if (!opts.intercomToken) {
      errors.push(
        "Intercom access token is required. Pass --intercom-token or set INTERCOM_ACCESS_TOKEN."
      );
    }

    if (!opts.dryRun && !opts.helpnestKey) {
      errors.push(
        "HelpNest API key is required. Pass --helpnest-key or set HELPNEST_API_KEY."
      );
    }

    const validStates = ["published", "draft", "all"];
    if (!validStates.includes(opts.state)) {
      errors.push(
        `Invalid --state value "${opts.state}". Must be one of: ${validStates.join(", ")}.`
      );
    }

    if (errors.length > 0) {
      for (const err of errors) {
        console.error(chalk.red(`  error: ${err}`));
      }
      process.exit(1);
    }

    // ------------------------------------------------------------------
    // 2. Initialise clients
    // ------------------------------------------------------------------
    const intercom = new IntercomClient({ accessToken: opts.intercomToken! });

    // HelpNestClient is only needed for real (non-dry-run) migrations.
    const helpnest = opts.dryRun
      ? null
      : new HelpNestClient({
          baseUrl: opts.helpnestUrl,
          apiKey: opts.helpnestKey!,
        });

    const result: MigrationResult = {
      collections: { success: 0, failed: 0 },
      articles: { success: 0, failed: 0, skipped: 0 },
    };

    // Maps Intercom collection id → HelpNest collection id
    const collectionIdMap = new Map<string, string>();

    // ------------------------------------------------------------------
    // 3. Collections
    // ------------------------------------------------------------------
    const collectionSpinner = ora("Fetching Intercom collections...").start();
    let intercomCollections: IntercomCollection[] = [];

    try {
      intercomCollections = await intercom.getCollections();
      collectionSpinner.succeed(
        `Fetched ${intercomCollections.length} collection(s) from Intercom`
      );
    } catch (err) {
      collectionSpinner.fail("Failed to fetch Intercom collections");
      console.error(chalk.red(String(err)));
      process.exit(1);
    }

    if (opts.dryRun) {
      console.log(chalk.dim("\n[dry-run] Collections that would be created:"));
      for (const col of intercomCollections) {
        console.log(chalk.cyan(`  • ${col.name}`));
      }
    } else {
      const createSpinner = ora("Creating collections in HelpNest...").start();

      for (const ic of intercomCollections) {
        const payload = transformCollection(ic);

        // Resolve parent: if the Intercom collection has a parent and we
        // already mapped it, attach it. Otherwise skip parentId.
        if (ic.parent_id !== null && collectionIdMap.has(ic.parent_id)) {
          payload.parentId = collectionIdMap.get(ic.parent_id);
        }

        try {
          const created = await helpnest!.createCollection(payload);
          collectionIdMap.set(ic.id, created.id);
          result.collections.success++;
        } catch (err) {
          result.collections.failed++;
          createSpinner.warn(
            chalk.yellow(`  Collection "${ic.name}" failed: ${String(err)}`)
          );
        }
      }

      createSpinner.succeed(
        `Collections: ${result.collections.success} created, ${result.collections.failed} failed`
      );
    }

    if (opts.collectionsOnly) {
      printSummary(result, opts.dryRun ?? false);
      process.exit(0);
    }

    // ------------------------------------------------------------------
    // 4. Articles
    // ------------------------------------------------------------------
    const articleFetchSpinner = ora("Fetching Intercom articles...").start();
    let allArticles = await (async () => {
      try {
        const articles = await intercom.getArticles();
        articleFetchSpinner.succeed(
          `Fetched ${articles.length} article(s) from Intercom`
        );
        return articles;
      } catch (err) {
        articleFetchSpinner.fail("Failed to fetch Intercom articles");
        console.error(chalk.red(String(err)));
        process.exit(1);
      }
    })();

    // Filter by requested state
    const targetArticles =
      opts.state === "all"
        ? allArticles
        : allArticles.filter((a) => a.state === opts.state);

    const skippedCount = allArticles.length - targetArticles.length;
    if (skippedCount > 0) {
      console.log(
        chalk.dim(
          `  Skipping ${skippedCount} article(s) not matching state "${opts.state}"`
        )
      );
    }
    result.articles.skipped = skippedCount;

    if (opts.dryRun) {
      console.log(
        chalk.dim(
          `\n[dry-run] ${targetArticles.length} article(s) that would be created:`
        )
      );
      for (const a of targetArticles) {
        console.log(chalk.cyan(`  • [${a.state}] ${a.title}`));
      }
      printSummary(result, true);
      process.exit(0);
    }

    // ------------------------------------------------------------------
    // 5. Create articles in HelpNest
    // ------------------------------------------------------------------
    const articleCreateSpinner = ora(
      `Creating ${targetArticles.length} article(s) in HelpNest...`
    ).start();

    for (const ia of targetArticles) {
      // Resolve HelpNest collection id from the Intercom parent_id.
      // Articles without a mapped collection are skipped — they cannot
      // be orphaned in HelpNest's data model.
      const helpnestCollectionId =
        ia.parent_id !== null
          ? collectionIdMap.get(String(ia.parent_id))
          : undefined;

      if (helpnestCollectionId === undefined) {
        result.articles.skipped++;
        articleCreateSpinner.warn(
          chalk.yellow(
            `  Article "${ia.title}" skipped: no matching HelpNest collection for Intercom parent_id ${ia.parent_id}`
          )
        );
        continue;
      }

      const payload = transformArticle(ia, helpnestCollectionId);

      try {
        await helpnest!.createArticle(payload);
        result.articles.success++;
      } catch (err) {
        result.articles.failed++;
        articleCreateSpinner.warn(
          chalk.yellow(`  Article "${ia.title}" failed: ${String(err)}`)
        );
      }
    }

    articleCreateSpinner.succeed(
      `Articles: ${result.articles.success} created, ${result.articles.failed} failed, ${result.articles.skipped} skipped`
    );

    // ------------------------------------------------------------------
    // 6. Summary
    // ------------------------------------------------------------------
    printSummary(result, false);
  });

function printSummary(result: MigrationResult, isDryRun: boolean): void {
  const label = isDryRun ? chalk.yellow("DRY RUN — ") : "";

  console.log("\n" + chalk.bold("Migration Summary") + (isDryRun ? chalk.yellow(" (no changes made)") : ""));
  console.log(chalk.dim("─".repeat(42)));

  console.log(
    chalk.bold("Collections"),
    `  ${chalk.green(String(result.collections.success))} created`,
    `  ${result.collections.failed > 0 ? chalk.red(String(result.collections.failed)) : chalk.dim("0")} failed`
  );

  console.log(
    chalk.bold("Articles   "),
    `  ${chalk.green(String(result.articles.success))} created`,
    `  ${result.articles.failed > 0 ? chalk.red(String(result.articles.failed)) : chalk.dim("0")} failed`,
    `  ${chalk.dim(String(result.articles.skipped))} skipped`
  );

  console.log(chalk.dim("─".repeat(42)));

  const totalFailed = result.collections.failed + result.articles.failed;
  if (totalFailed > 0) {
    console.log(
      chalk.yellow(
        `\n${label}${totalFailed} item(s) failed. Review the warnings above and re-run if needed.`
      )
    );
  } else if (!isDryRun) {
    console.log(chalk.green("\nMigration complete."));
  }
}

program.parse(process.argv);
