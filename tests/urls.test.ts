import { describe, expect, it } from "vitest";
import { matchTarget, readRequest, roomIdFromPageUrl } from "../src/core/urls";

const API = "https://api.zeta-ai.io/v1/rooms/room-1";

describe("matchTarget", () => {
  it("방 정보 GET은 room.seen이다", () => {
    expect(matchTarget("GET", API)).toEqual({ kind: "room.seen", roomId: "room-1" });
  });

  it("메시지 목록 GET은 쿼리가 있든 없든 messages.page다", () => {
    const expected = { kind: "messages.page", roomId: "room-1" };
    expect(matchTarget("GET", `${API}/messages`)).toEqual(expected);
    expect(matchTarget("GET", `${API}/messages?limit=31&cursor=abc`)).toEqual(expected);
  });

  it("stream POST는 message.completed다", () => {
    expect(matchTarget("POST", `${API}/messages/stream`)).toEqual({
      kind: "message.completed",
      roomId: "room-1",
    });
  });

  it("메시지 PUT은 message.updated다", () => {
    expect(matchTarget("PUT", `${API}/messages/MESSAGE-898-c`)).toEqual({
      kind: "message.updated",
      roomId: "room-1",
    });
  });

  it("stream 경로를 메시지 id가 'stream'인 message.updated로 오인하지 않는다", () => {
    expect(matchTarget("PUT", `${API}/messages/stream`)).toBeNull();
  });

  it("메서드가 다르면 대상이 아니다", () => {
    expect(matchTarget("DELETE", API)).toBeNull();
    expect(matchTarget("POST", `${API}/messages`)).toBeNull();
    expect(matchTarget("GET", `${API}/messages/stream`)).toBeNull();
    expect(matchTarget("GET", `${API}/messages/MESSAGE-898-c`)).toBeNull();
  });

  it("관찰 대상이 아닌 경로는 무시한다", () => {
    expect(matchTarget("GET", `${API}/messages/MESSAGE-1/candidates`)).toBeNull();
    expect(matchTarget("POST", `${API}/messages/MESSAGE-1/candidates/stream`)).toBeNull();
    expect(matchTarget("PUT", `${API}/settings/cyoa`)).toBeNull();
    expect(matchTarget("GET", "https://api.zeta-ai.io/v1/rooms")).toBeNull();
    expect(matchTarget("GET", "https://api.zeta-ai.io/v1/plots/plot-1")).toBeNull();
  });

  it("다른 호스트는 경로가 같아도 무시한다", () => {
    expect(matchTarget("GET", "https://example.com/v1/rooms/room-1")).toBeNull();
    expect(matchTarget("GET", "https://evil.example/?next=https://api.zeta-ai.io/v1/rooms/room-1")).toBeNull();
  });
});

describe("readRequest", () => {
  it("문자열 URL은 메서드를 적지 않으면 GET이다", () => {
    expect(readRequest(API)).toEqual({ method: "GET", url: API });
  });

  it("URL 객체를 받는다", () => {
    expect(readRequest(new URL(API), { method: "PUT" })).toEqual({ method: "PUT", url: API });
  });

  it("Request 객체에서 URL과 메서드를 읽는다", () => {
    const request = new Request(`${API}/messages/stream`, { method: "POST" });
    expect(readRequest(request)).toEqual({ method: "POST", url: `${API}/messages/stream` });
  });

  it("init의 메서드가 Request의 메서드보다 우선한다", () => {
    const request = new Request(API, { method: "POST" });
    expect(readRequest(request, { method: "GET" }).method).toBe("GET");
  });

  it("소문자 메서드를 대문자로 맞춘다", () => {
    expect(readRequest(API, { method: "put" }).method).toBe("PUT");
  });
});

describe("roomIdFromPageUrl", () => {
  it("대화방 페이지 URL에서 roomId를 뽑는다", () => {
    expect(roomIdFromPageUrl("https://zeta-ai.io/ko/rooms/room-1")).toBe("room-1");
    expect(roomIdFromPageUrl("https://zeta-ai.io/ja/rooms/room-2?from=home#top")).toBe("room-2");
  });

  it("대화방이 아닌 페이지는 null이다", () => {
    expect(roomIdFromPageUrl("https://zeta-ai.io/ko")).toBeNull();
    expect(roomIdFromPageUrl("https://zeta-ai.io/ko/plots/plot-1")).toBeNull();
    expect(roomIdFromPageUrl("https://zeta-ai.io/rooms/room-1")).toBeNull();
  });

  it("zeta가 아닌 사이트와 URL이 아닌 문자열은 null이다", () => {
    expect(roomIdFromPageUrl("https://example.com/ko/rooms/room-1")).toBeNull();
    expect(roomIdFromPageUrl("chrome://extensions")).toBeNull();
    expect(roomIdFromPageUrl("")).toBeNull();
  });
});
