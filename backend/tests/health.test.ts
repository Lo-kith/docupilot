import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";

describe("GET /api/health", () => {
  it("returns structured service health payload", async () => {
    const app = createApp();
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.service).toBe("docupilot-backend");
    expect(["ok", "degraded"]).toContain(response.body.data.status);
    expect(response.body.data.dependencies).toBeDefined();
  });

  it("returns standardized 404 envelope for unknown route", async () => {
    const app = createApp();
    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.code).toBe("ROUTE_NOT_FOUND");
  });
});
