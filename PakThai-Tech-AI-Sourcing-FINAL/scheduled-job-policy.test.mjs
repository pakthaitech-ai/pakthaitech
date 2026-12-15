import test from "node:test";
import assert from "node:assert/strict";
import { FREE_TIER_DISCOVERY_UTC_HOURS, scheduledMaintenancePolicy } from "./src/scheduled-job-policy.js";

test("catalog refresh runs twice per hour on the ten-minute cron without overlapping the daily sync", () => {
  let runs = 0;
  for (let hour = 0; hour < 24; hour++) {
    for (const minute of [0, 10, 20, 30, 40, 50]) {
      const policy = scheduledMaintenancePolicy({
        cron: "*/10 * * * *",
        scheduledTime: Date.UTC(2026, 11, 14, hour, minute)
      });
      if (policy.runCatalogSync) runs++;
      assert.equal(policy.runCatalogSync, minute === 20 || minute === 50);
    }
  }
  assert.equal(runs, 48);
  const daily = scheduledMaintenancePolicy({
    cron: "0 2 * * *",
    scheduledTime: Date.UTC(2026, 11, 14, 2, 0)
  });
  assert.equal(daily.runCatalogSync, false);
});

test("free-tier discovery rotates four times per day without adding Cron triggers", () => {
  assert.deepEqual(FREE_TIER_DISCOVERY_UTC_HOURS, [0, 6, 12, 18]);
  const runs = [];
  for (let hour = 0; hour < 24; hour++) {
    const policy = scheduledMaintenancePolicy({
      cron: "*/10 * * * *",
      scheduledTime: Date.UTC(2026, 11, 14, hour, 0)
    });
    if (policy.runProspectDiscovery) runs.push(hour);
  }
  assert.deepEqual(runs, [0, 6, 12, 18]);
});

test("seller and buyer AI prospect screening each run once per UTC/Pakistan date", () => {
  const sellerRuns = [];
  const buyerRuns = [];
  for (let hour = 0; hour < 24; hour++) {
    for (const minute of [0, 10, 20, 30, 40, 50]) {
      const policy = scheduledMaintenancePolicy({
        cron: "*/10 * * * *",
        scheduledTime: Date.UTC(2026, 11, 14, hour, minute)
      });
      if (policy.runSellerAiScreening) sellerRuns.push([hour, minute]);
      if (policy.runBuyerAiScreening) buyerRuns.push([hour, minute]);
    }
  }
  assert.deepEqual(sellerRuns, [[0, 10]]);
  assert.deepEqual(buyerRuns, [[0, 20]]);
});

test("D1 phase two remains hourly and wrong cron never runs maintenance", () => {
  let phase2 = 0;
  let gmail = 0;
  for (let hour = 0; hour < 24; hour++) {
    const policy = scheduledMaintenancePolicy({
      cron: "*/10 * * * *",
      scheduledTime: Date.UTC(2026, 11, 14, hour, 0)
    });
    for (const minute of [30, 40]) {
      const tick = scheduledMaintenancePolicy({
        cron: "*/10 * * * *",
        scheduledTime: Date.UTC(2026, 11, 14, hour, minute)
      });
      if (tick.runPhase2) phase2++;
      if (tick.runGmailAutoReply) gmail++;
    }
  }
  assert.equal(phase2, 24);
  assert.equal(gmail, 24);
  const wrong = scheduledMaintenancePolicy({
    cron: "0 2 * * *",
    scheduledTime: Date.UTC(2026, 11, 14, 2, 0)
  });
  assert.equal(Object.values(wrong).some(Boolean), false);
});
