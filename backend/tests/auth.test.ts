import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";

describe("Authentication & Protected Routes", () => {
  const testEmail = `vitest_${Date.now()}@docupilot.local`;
  let createdUserId: string | null = null;

  afterAll(async () => {
    if (createdUserId) {
      await prisma.user.deleteMany({ where: { id: createdUserId } });
    }
    await prisma.$disconnect();
  });

  it("blocks unauthenticated access to protected routes", async () => {
    const app = createApp();
    const res = await request(app).get("/api/documents");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe("UNAUTHORIZED");
  });

  it("registers, logs in, and returns authenticated profile", async () => {
    const app = createApp();

    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Test Engineer",
      email: testEmail,
      password: "StrongPassword123!",
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.success).toBe(true);
    expect(registerRes.body.data.token).toBeTruthy();
    createdUserId = registerRes.body.data.user.id;

    const loginRes = await request(app).post("/api/auth/login").send({
      email: testEmail,
      password: "StrongPassword123!",
    });

    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.token as string;

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe(testEmail);
  });
});
