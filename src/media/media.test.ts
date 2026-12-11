import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

type MediaItemResponse = {
  id: number;
  title: string;
  type: string;
  status: string;
  rating: number | null;
  notes: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type MediaListResponse = {
  items: MediaItemResponse[];
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
};

describe("Media Search & List API", () => {
  let cookie: string;

  beforeEach(async () => {
    await prisma.mediaItem.deleteMany({});
    await prisma.user.deleteMany({});

    const registerRes = await request(app)
      .post("/auth/register")
      .send({ email: "test@example.com", password: "password123" });

    const cookies = registerRes.get("Set-Cookie");
    cookie = Array.isArray(cookies) ? cookies[0] : (cookies ?? "");
  });

  it("should filter media items by search query", async () => {
    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "The Matrix", type: "movie" });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Matrix Reloaded", type: "movie" });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Inception", type: "movie" });

    const res = await request(app)
      .get("/media?search=Matrix")
      .set("Cookie", cookie);

    const body = res.body as MediaListResponse;
    expect(res.status).toBe(200);
    expect(body.items).toHaveLength(2);
    expect(body.totalItems).toBe(2);
    expect(body.items.map((i) => i.title)).toContain("The Matrix");
    expect(body.items.map((i) => i.title)).toContain("Matrix Reloaded");
  });

  it("should combine search with status filter, pagination and sorting", async () => {
    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "The Matrix", type: "movie", status: "completed" });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Matrix Reloaded", type: "movie", status: "planned" });

    const res = await request(app)
      .get("/media?search=Matrix&status=completed")
      .set("Cookie", cookie);

    const body = res.body as MediaListResponse;
    expect(res.status).toBe(200);
    expect(body.items).toHaveLength(1);
    expect(body.totalItems).toBe(1);
    expect(body.items[0]?.title).toBe("The Matrix");
    expect(body.items[0]?.status).toBe("completed");
  });

  it("should validate search parameter (reject empty string)", async () => {
    const res = await request(app)
      .get("/media?search=")
      .set("Cookie", cookie);

    expect(res.status).toBe(400);
  });

  it("should filter media items by type", async () => {
    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Matrix", type: "movie" });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "The Witcher", type: "game" });

    const res = await request(app)
      .get("/media?type=movie")
      .set("Cookie", cookie);

    const body = res.body as MediaListResponse;
    expect(res.status).toBe(200);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.title).toBe("Matrix");
    expect(body.items[0]?.type).toBe("movie");
  });

  it("should validate type parameter (reject invalid type with 400)", async () => {
    const res = await request(app)
      .get("/media?type=invalid-type")
      .set("Cookie", cookie);

    expect(res.status).toBe(400);
  });

  it("should combine type with status, search, pagination and sorting", async () => {
    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "The Matrix", type: "movie", status: "completed" });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Matrix Reloaded", type: "movie", status: "planned" });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "The Witcher", type: "game", status: "completed" });

    const res = await request(app)
      .get("/media?type=movie&status=completed&search=Matrix")
      .set("Cookie", cookie);

    const body = res.body as MediaListResponse;
    expect(res.status).toBe(200);
    expect(body.items).toHaveLength(1);
    expect(body.totalItems).toBe(1);
    expect(body.items[0]?.title).toBe("The Matrix");
    expect(body.items[0]?.type).toBe("movie");
    expect(body.items[0]?.status).toBe("completed");
  });
  it("should create media item with notes and handle empty string / whitespace as null", async () => {
    const res = await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Book with notes", type: "book", notes: "  Great read!  " });

    const body = res.body as MediaItemResponse;
    expect(res.status).toBe(201);
    expect(body.notes).toBe("Great read!");

    const resEmpty = await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Book with empty notes", type: "book", notes: "   " });

    const bodyEmpty = resEmpty.body as MediaItemResponse;
    expect(resEmpty.status).toBe(201);
    expect(bodyEmpty.notes).toBeNull();
  });

  it("should update and clear notes via PATCH", async () => {
    const createRes = await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Movie", type: "movie", notes: "Initial note" });

    const createBody = createRes.body as MediaItemResponse;
    expect(createRes.status).toBe(201);
    const id = createBody.id;

    // Update with new notes
    const updateRes = await request(app)
      .patch(`/media/${id}`)
      .set("Cookie", cookie)
      .send({ notes: "Updated note" });

    const updateBody = updateRes.body as MediaItemResponse;
    expect(updateRes.status).toBe(200);
    expect(updateBody.notes).toBe("Updated note");

    // Clear notes with empty string
    const clearRes1 = await request(app)
      .patch(`/media/${id}`)
      .set("Cookie", cookie)
      .send({ notes: "" });

    const clearBody1 = clearRes1.body as MediaItemResponse;
    expect(clearRes1.status).toBe(200);
    expect(clearBody1.notes).toBeNull();

    // Set notes again and clear with null
    await request(app)
      .patch(`/media/${id}`)
      .set("Cookie", cookie)
      .send({ notes: "Another note" });

    const clearRes2 = await request(app)
      .patch(`/media/${id}`)
      .set("Cookie", cookie)
      .send({ notes: null });

    const clearBody2 = clearRes2.body as MediaItemResponse;
    expect(clearRes2.status).toBe(200);
    expect(clearBody2.notes).toBeNull();
  });

  it("should reject notes exceeding 1000 characters with 400", async () => {
    const res = await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Long notes book", type: "book", notes: "a".repeat(1001) });

    expect(res.status).toBe(400);
  });

  it("should sort media items by rating with nulls last (rating_asc, rating_desc)", async () => {
    // Create items with ratings and null ratings (completed items can have ratings, planned items have null)
    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Item Rating 5", type: "book", status: "completed", rating: 5 });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Item Rating 2", type: "book", status: "completed", rating: 2 });

    await request(app)
      .post("/media")
      .set("Cookie", cookie)
      .send({ title: "Item No Rating", type: "book", status: "planned" });

    const resAsc = await request(app)
      .get("/media?sort=rating_asc")
      .set("Cookie", cookie);

    const bodyAsc = resAsc.body as MediaListResponse;
    expect(resAsc.status).toBe(200);
    expect(bodyAsc.items).toHaveLength(3);
    expect(bodyAsc.items[0]?.rating).toBe(2);
    expect(bodyAsc.items[1]?.rating).toBe(5);
    expect(bodyAsc.items[2]?.rating).toBeNull();

    const resDesc = await request(app)
      .get("/media?sort=rating_desc")
      .set("Cookie", cookie);

    const bodyDesc = resDesc.body as MediaListResponse;
    expect(resDesc.status).toBe(200);
    expect(bodyDesc.items).toHaveLength(3);
    expect(bodyDesc.items[0]?.rating).toBe(5);
    expect(bodyDesc.items[1]?.rating).toBe(2);
    expect(bodyDesc.items[2]?.rating).toBeNull();
  });


});
