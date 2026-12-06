/**
 * HTTP handler that grants the `isAllowed` custom claim to a user by email.
 *
 * Only admins may call it: the request must carry `Authorization: Bearer <ID token>`
 * of a user whose token has `admin === true` or whose verified email is listed in
 * `adminEmails`. There are no CORS headers on purpose: the function is meant to be
 * called from a terminal (curl), never from a browser page.
 *
 * Dependencies are injected so the handler can be unit tested without Firebase.
 *
 * @param {object} deps
 * @param {() => import("firebase-admin/auth").Auth} deps.getAuth
 * @param {() => string[]} deps.getAdminEmails
 * @param {{ info: Function, warn: Function, error: Function }} deps.logger
 * @returns {(req: object, res: object) => Promise<void>}
 */
function createSetAllowedUserClaimHandler({ getAuth, getAdminEmails, logger }) {
  return async (req, res) => {
    if (req.method !== "POST") {
      res.set("Allow", "POST");
      res.status(405).send({ error: "Method Not Allowed" });
      return;
    }

    const match = /^Bearer (.+)$/.exec(req.headers?.authorization ?? "");
    if (!match) {
      res.status(401).send({ error: "Unauthorized" });
      return;
    }

    let caller;
    try {
      caller = await getAuth().verifyIdToken(match[1]);
    } catch {
      res.status(401).send({ error: "Unauthorized" });
      return;
    }

    if (!isAdmin(caller, getAdminEmails())) {
      logger.warn("setAllowedUserClaim: caller is not an admin", {
        uid: caller.uid,
      });
      res.status(403).send({ error: "Forbidden" });
      return;
    }

    const email =
      typeof req.body?.email === "string" ? req.body.email.trim() : "";
    if (!email) {
      res
        .status(400)
        .send({ error: "O corpo da requisição deve conter um 'email'." });
      return;
    }

    try {
      const auth = getAuth();
      const user = await auth.getUserByEmail(email);
      // Keep existing claims (e.g. `admin`) instead of replacing them.
      await auth.setCustomUserClaims(user.uid, {
        ...user.customClaims,
        isAllowed: true,
      });

      logger.info("setAllowedUserClaim: claim granted", {
        by: caller.uid,
        uid: user.uid,
      });
      res.status(200).send({
        message: `Sucesso! O usuário ${email} agora tem a permissão 'isAllowed'.`,
      });
    } catch (error) {
      if (error?.code === "auth/user-not-found") {
        res.status(404).send({ error: "Usuário não encontrado." });
        return;
      }
      logger.error("setAllowedUserClaim: failed to set claim", error);
      res.status(500).send({ error: "Erro interno." });
    }
  };
}

/**
 * @param {{ admin?: unknown, email?: string, email_verified?: boolean }} token
 * @param {string[]} adminEmails
 * @returns {boolean}
 */
function isAdmin(token, adminEmails) {
  if (token.admin === true) return true;
  if (!token.email || token.email_verified !== true) return false;
  const email = token.email.toLowerCase();
  return adminEmails.some((admin) => admin.trim().toLowerCase() === email);
}

module.exports = { createSetAllowedUserClaimHandler, isAdmin };
