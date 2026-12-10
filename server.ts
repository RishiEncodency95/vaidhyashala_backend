import app from "./src/app";
import { connectDB } from "./src/config/db";
import { connectRedis, isRedisConnected } from "./src/config/redis";
import { isCloudinaryConfigured } from "./src/config/cloudinary";
import { env } from "./src/config/env";
import { logger } from "./src/utils/logger";
import { autoSeedSuperAdmin } from "./src/utils/autoSeed";
import { seedSystemServicesIfEmpty } from "./src/modules/systemServices/systemServices.service";
import { startEnquirySweep } from "./src/modules/chat/enquiryRouting.service";
import { startWebsiteSchedule } from "./src/modules/chat/chat.website";
import { warmPassages } from "./src/modules/chat/chat.training";
import { startTeamRefresh } from "./src/modules/chat/chat.team";
import { attachCallSocket } from "./src/modules/chat/chat.pipeline";
import { attachPhoneSocket } from "./src/modules/calling/calling.bridge";
import { startCampaignWorker } from "./src/modules/calling/calling.campaigns";
import { startRecordingSweep } from "./src/modules/calling/calling.settings";
import { seedPresetAgentsOnce } from "./src/modules/calling/calling.presets";
import { startCallbackSweep } from "./src/modules/chat/chat.callback";
import { startSiteSettingsRefresh } from "./src/modules/chatbot/chatbot.runtime";

const startServer = async (): Promise<void> => {
  try {
    // Database connections pehle (with audience-strip route mounted)
    await connectDB();
    await connectRedis();
    await autoSeedSuperAdmin();
    await seedSystemServicesIfEmpty();
    // Notification Settings: reassign / report enquiries not answered in time
    startEnquirySweep();
    // Callbacks left halfway (no OTP / time / language yet) go to the team with what is known
    startCallbackSweep();
    // Admin -> Chatbot Settings (voice, call limits, OTP...): read now and every minute
    startSiteSettingsRefresh();
    // The chatbot reads the website by itself, daily (admin -> AI Training -> Website)
    startWebsiteSchedule();
    warmPassages();
    startTeamRefresh();
    // AI Calling: ready-made voice agents, bulk-calling worker, recording retention sweep
    await seedPresetAgentsOnce();
    startCampaignWorker();
    startRecordingSweep();

    const server = app.listen(env.PORT, () => {
      // ─── Startup Status ───────────────────────────────
      console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      console.log("  🚀  Server     : http://localhost:" + env.PORT);
      console.log("  🍃  MongoDB    : ✅ Connected");

      if (isRedisConnected()) {
        console.log("  ⚡  Redis      : ✅ Connected — Cache Active");
      } else {
        console.log("  ⚡  Redis      : ❌ Not Running");
        console.log("  💡  Tip        : Run redis-server before testing data");
      }

      if (isCloudinaryConfigured()) {
        console.log("  ☁️   Cloudinary : ✅ Connected (" + (process.env.CLOUDINARY_CLOUD_NAME || "Active") + ")");
      } else {
        console.log("  ☁️   Cloudinary : ❌ Not Configured");
      }

      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
    });

    // The chatbot's spoken call over a WebSocket (Deepgram hears, OpenAI thinks, Sarvam speaks) + AI phone calls
    attachCallSocket(server);
    attachPhoneSocket(server);

    // Graceful shutdown — Ctrl+C ya SIGTERM pe
    const shutdown = async (signal: string) => {
      logger.warn(`${signal} received — shutting down gracefully...`);
      server.close(async () => {
        logger.info("HTTP server closed");
        process.exit(0);
      });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));

    // Unhandled promise rejections
    process.on("unhandledRejection", (err: Error) => {
      logger.error("UNHANDLED REJECTION:", err.message);
      server.close(() => process.exit(1));
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
};

// Restart trigger: 2026-09-19
startServer();

