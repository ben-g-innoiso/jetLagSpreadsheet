// scripts/generateAllData.js
// Master script that runs all data generation scripts in sequence
//
// Generates:
//   - src/data/sleeperStandings.generated.json
//   - src/data/matchups.generated.json
//   - src/data/transactions.generated.json
//   - src/data/drafts.generated.json
//   - src/data/rosters.generated.json
//   - src/data/playerStats.generated.json
//
// Run:
//   node scripts/generateAllData.js

import { spawn } from "node:child_process";
import path from "node:path";

const scripts = [
  { name: "Sleeper Standings", file: "generateSleeperStandings.js" },
  { name: "Matchup Data", file: "generateMatchupData.js" },
  { name: "Transaction Data", file: "generateTransactionData.js" },
  { name: "Draft Data", file: "generateDraftData.js" },
  { name: "Roster Data", file: "generateRosterData.js" },
  { name: "Player Stats", file: "generatePlayerStats.js" },
];

function runScript(scriptPath, name) {
  return new Promise((resolve, reject) => {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`Running: ${name}`);
    console.log("=".repeat(60));

    const child = spawn("node", [scriptPath], {
      stdio: "inherit",
      cwd: process.cwd(),
    });

    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${name} exited with code ${code}`));
      }
    });

    child.on("error", (err) => {
      reject(new Error(`${name} failed to start: ${err.message}`));
    });
  });
}

async function main() {
  console.log("🚀 Starting full data generation...");
  console.log(`   ${scripts.length} scripts to run\n`);

  const startTime = Date.now();
  const results = [];

  for (const script of scripts) {
    const scriptPath = path.join(process.cwd(), "scripts", script.file);

    try {
      await runScript(scriptPath, script.name);
      results.push({ name: script.name, status: "✅ Success" });
    } catch (err) {
      results.push({ name: script.name, status: `❌ Failed: ${err.message}` });
      console.error(`\n${err.message}`);
      // Continue with other scripts even if one fails
    }
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log(`\n${"=".repeat(60)}`);
  console.log("Summary");
  console.log("=".repeat(60));

  for (const result of results) {
    console.log(`  ${result.status} - ${result.name}`);
  }

  const failed = results.filter(r => r.status.includes("Failed")).length;

  console.log(`\n⏱️  Total time: ${elapsed}s`);

  if (failed > 0) {
    console.log(`\n⚠️  ${failed} script(s) failed`);
    process.exit(1);
  } else {
    console.log(`\n🎉 All data generated successfully!`);
  }
}

main().catch((err) => {
  console.error("❌ Fatal error:", err);
  process.exit(1);
});
