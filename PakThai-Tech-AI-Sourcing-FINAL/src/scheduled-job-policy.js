// Free-first pacing for scheduled discovery and AI screening.
// Keep the existing three Cloudflare Cron triggers and pace source refreshes in small batches.
export const FREE_TIER_DISCOVERY_UTC_HOURS = Object.freeze([0, 6, 12, 18]);

export function scheduledMaintenancePolicy(event) {
  const cron = String(event?.cron || "").trim();
  if (cron !== "*/10 * * * *") {
    return {
      runCatalogSync: false,
      runProspectDiscovery: false,
      runSellerAiScreening: false,
      runBuyerAiScreening: false,
      runPhase2: false,
      runGmailAutoReply: false
    };
  }

  const scheduledAt = new Date(Number(event?.scheduledTime || Date.now()));
  const hour = scheduledAt.getUTCHours();
  const minute = scheduledAt.getUTCMinutes();
  return {
    // Refresh ten source products every 30 minutes; the 512-item catalog completes in about 26 hours.
    // Keep the batch small to respect Workers subrequest and source rate limits.
    runCatalogSync: minute === 20 || minute === 50,
    // Four low-frequency discovery cycles per day rotate through the five free-source lanes.
    runProspectDiscovery: minute === 0 && FREE_TIER_DISCOVERY_UTC_HOURS.includes(hour),
    // AI screening runs once per Pakistan calendar day: two seller prospects + one buyer prospect.
    runSellerAiScreening: hour === 0 && minute === 10,
    runBuyerAiScreening: hour === 0 && minute === 20,
    // Matching is D1-only and remains hourly; no paid API or AI model call is added here.
    runPhase2: minute === 30,
    // This remains a no-op while EMAIL_AUTO_REPLY_ENABLED=false.
    runGmailAutoReply: minute === 40
  };
}
