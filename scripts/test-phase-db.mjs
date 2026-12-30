#!/usr/bin/env node
/* Integration tests for the phase-transition database layer.
   Run: npm run test:phase-db

   Spins up a THROWAWAY Postgres, builds a replica of the live schema, applies
   supabase/38-phase-provenance.sql to it, and runs the two SQL suites. It
   never touches the production database — the point is to prove the migration
   and the guard trigger before anyone runs them for real.

   Needs a local postgres server binary. If there is none, it says so and
   exits 0 rather than failing a CI run that was never going to have one:
   a skipped check that announces itself beats a red tick nobody can fix. */

import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = process.env.PHASE_TEST_PORT || "5433";
const SOCK = "/tmp";
const BIN = ["/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/15/bin", "/usr/local/pgsql/bin"]
  .find((d) => existsSync(join(d, "initdb")));

if (!BIN) {
  console.log("  — no local postgres found; skipping the database suite.");
  console.log("    Install one (apt-get install postgresql) to run it, or apply");
  console.log("    supabase/38-phase-provenance.sql to a Supabase branch and run");
  console.log("    scripts/test-phase-rpc.sql and scripts/test-phase-guard.sql there.");
  process.exit(0);
}

const here = new URL(".", import.meta.url).pathname;
/* psql writes RAISE NOTICE to stderr, and the suites report through notices,
   so stderr has to be merged in or every assertion is invisible and the run
   reports a cheerful zero. */
const psql = (args) =>
  execSync(["psql", "-h", SOCK, "-p", PORT, "-U", "postgres",
    ...args.map((a) => (/[^\w./=-]/.test(a) ? "'" + String(a).replace(/'/g, "'\\''") + "'" : a)),
    "2>&1"].join(" "), { encoding: "utf8" });

let data = null, started = false;
try {
  data = mkdtempSync("/var/lib/postgresql/phasetest-");
  execSync(`chown -R postgres ${data}`);
  execSync(`su postgres -c "${BIN}/initdb -D ${data} -A trust -U postgres"`, { stdio: "ignore" });
  execSync(`su postgres -c "${BIN}/pg_ctl -D ${data} -o '-p ${PORT} -k ${SOCK}' -l ${data}/log start"`, { stdio: "ignore" });
  started = true;
  for (let i = 0; i < 30; i++) {
    try { psql(["-tAc", "select 1"]); break; } catch (e) { execSync("sleep 0.5"); }
  }

  psql(["-q", "-c", "do $$ begin if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$;"]);
  psql(["-q", "-v", "ON_ERROR_STOP=1", "-f", join(here, "sandbox-phase-schema.sql")]);
  psql(["-q", "-v", "ON_ERROR_STOP=1", "-f", join(here, "..", "supabase", "38-phase-provenance.sql")]);
  /* Applied twice on purpose: the migration must be idempotent, because the
     person running it will not know whether a previous attempt got halfway. */
  psql(["-q", "-v", "ON_ERROR_STOP=1", "-f", join(here, "..", "supabase", "38-phase-provenance.sql")]);
  console.log("  ✓ the migration applies cleanly, twice (idempotent)");

  let pass = 1, fail = 0;
  for (const suite of ["test-phase-rpc.sql", "test-phase-guard.sql"]) {
    psql(["-q", "-f", join(here, "sandbox-phase-seed.sql")]);
    const out = psql(["-f", join(here, suite)]);
    for (const line of out.split("\n")) {
      const m = line.match(/(PASS|FAIL)\s\s(.*)$/);
      if (!m) continue;
      if (m[1] === "PASS") { pass++; console.log("  ✓ " + m[2].trim()); }
      else { fail++; console.log("  ✗ " + m[2].trim()); }
    }
  }
  console.log("\n" + pass + " passed, " + fail + " failed\n");
  process.exitCode = fail ? 1 : 0;
} catch (e) {
  console.error("  ✗ the database suite could not run: " + (e.message || e));
  process.exitCode = 1;
} finally {
  try { if (started) execSync(`su postgres -c "${BIN}/pg_ctl -D ${data} stop -m immediate"`, { stdio: "ignore" }); } catch (e) {}
  try { if (data) rmSync(data, { recursive: true, force: true }); } catch (e) {}
}
