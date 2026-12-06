const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  createSetAllowedUserClaimHandler,
  isAdmin,
} = require("./setAllowedUserClaim");

const ADMIN_TOKEN = "admin-token";
const LISTED_TOKEN = "listed-token";
const USER_TOKEN = "user-token";

const decodedTokens = {
  [ADMIN_TOKEN]: { uid: "admin-uid", admin: true },
  [LISTED_TOKEN]: {
    uid: "listed-uid",
    email: "Boss@Example.com",
    email_verified: true,
  },
  [USER_TOKEN]: {
    uid: "user-uid",
    email: "player@example.com",
    email_verified: true,
  },
};

function createRes() {
  return {
    statusCode: undefined,
    body: undefined,
    headers: {},
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };
}

function createReq({ method = "POST", token, body } = {}) {
  return {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body,
  };
}

describe("setAllowedUserClaim handler", () => {
  let auth;
  let logs;
  let handler;

  beforeEach(() => {
    logs = { info: [], warn: [], error: [] };
    auth = {
      claimsSet: [],
      users: {
        "new@example.com": {
          uid: "new-uid",
          customClaims: { admin: true },
        },
      },
      async verifyIdToken(token) {
        const decoded = decodedTokens[token];
        if (!decoded) throw new Error("invalid token");
        return decoded;
      },
      async getUserByEmail(email) {
        const user = this.users[email];
        if (!user) {
          const error = new Error("not found");
          error.code = "auth/user-not-found";
          throw error;
        }
        return user;
      },
      async setCustomUserClaims(uid, claims) {
        this.claimsSet.push({ uid, claims });
      },
    };
    handler = createSetAllowedUserClaimHandler({
      getAuth: () => auth,
      getAdminEmails: () => ["boss@example.com"],
      logger: {
        info: (...args) => logs.info.push(args),
        warn: (...args) => logs.warn.push(args),
        error: (...args) => logs.error.push(args),
      },
    });
  });

  it("rejects methods other than POST with 405", async () => {
    const res = createRes();
    await handler(createReq({ method: "GET", token: ADMIN_TOKEN }), res);
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers.Allow, "POST");
    assert.equal(auth.claimsSet.length, 0);
  });

  it("returns 401 without a Bearer token", async () => {
    const res = createRes();
    await handler(createReq({ body: { email: "new@example.com" } }), res);
    assert.equal(res.statusCode, 401);
    assert.equal(auth.claimsSet.length, 0);
  });

  it("returns 401 when the token is invalid", async () => {
    const res = createRes();
    await handler(
      createReq({ token: "forged", body: { email: "new@example.com" } }),
      res,
    );
    assert.equal(res.statusCode, 401);
    assert.equal(auth.claimsSet.length, 0);
  });

  it("returns 403 when the caller is not an admin", async () => {
    const res = createRes();
    await handler(
      createReq({ token: USER_TOKEN, body: { email: "new@example.com" } }),
      res,
    );
    assert.equal(res.statusCode, 403);
    assert.equal(auth.claimsSet.length, 0);
    assert.equal(logs.warn.length, 1);
  });

  it("returns 400 when the email is missing", async () => {
    const res = createRes();
    await handler(createReq({ token: ADMIN_TOKEN, body: {} }), res);
    assert.equal(res.statusCode, 400);
  });

  it("grants the claim for an admin and keeps existing claims", async () => {
    const res = createRes();
    await handler(
      createReq({ token: ADMIN_TOKEN, body: { email: " new@example.com " } }),
      res,
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(auth.claimsSet, [
      { uid: "new-uid", claims: { admin: true, isAllowed: true } },
    ]);
    assert.equal(logs.info.length, 1);
  });

  it("accepts an admin listed in ADMIN_EMAILS", async () => {
    const res = createRes();
    await handler(
      createReq({ token: LISTED_TOKEN, body: { email: "new@example.com" } }),
      res,
    );
    assert.equal(res.statusCode, 200);
  });

  it("returns 404 when the target user does not exist", async () => {
    const res = createRes();
    await handler(
      createReq({ token: ADMIN_TOKEN, body: { email: "ghost@example.com" } }),
      res,
    );
    assert.equal(res.statusCode, 404);
  });

  it("returns a generic 500 without leaking the error message", async () => {
    auth.setCustomUserClaims = async () => {
      throw new Error("internal detail");
    };
    const res = createRes();
    await handler(
      createReq({ token: ADMIN_TOKEN, body: { email: "new@example.com" } }),
      res,
    );
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { error: "Erro interno." });
    assert.equal(logs.error.length, 1);
  });
});

describe("isAdmin", () => {
  it("accepts the admin claim", () => {
    assert.equal(isAdmin({ admin: true }, []), true);
  });

  it("matches listed emails case-insensitively when verified", () => {
    const token = { email: "Boss@Example.com", email_verified: true };
    assert.equal(isAdmin(token, [" boss@example.com "]), true);
  });

  it("rejects listed emails that are not verified", () => {
    const token = { email: "boss@example.com", email_verified: false };
    assert.equal(isAdmin(token, ["boss@example.com"]), false);
  });

  it("rejects truthy non-boolean admin claims and unlisted emails", () => {
    assert.equal(isAdmin({ admin: "true" }, []), false);
    const token = { email: "player@example.com", email_verified: true };
    assert.equal(isAdmin(token, ["boss@example.com"]), false);
  });
});
