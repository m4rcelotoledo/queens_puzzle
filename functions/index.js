const { onRequest } = require("firebase-functions/https");
const { defineList } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { createSetAllowedUserClaimHandler } = require("./setAllowedUserClaim");

initializeApp();

/** Emails allowed to grant `isAllowed` (bootstrap admins), set per environment. */
const adminEmails = defineList("ADMIN_EMAILS", {
  description: "Emails (comma-separated) allowed to call setAllowedUserClaim",
});

/**
 * Grants the `isAllowed` custom claim to a user. Admin only (see handler).
 * Deployed in the São Paulo region.
 */
exports.setAllowedUserClaim = onRequest(
  { region: "southamerica-east1" },
  createSetAllowedUserClaimHandler({
    getAuth,
    getAdminEmails: () => adminEmails.value(),
    logger,
  }),
);
