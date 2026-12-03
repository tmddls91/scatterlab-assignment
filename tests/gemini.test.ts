import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callGemini } from "../src/core/gemini";
import { buildPrompt } from "../src/core/recap-ai";
import { emptyRoom, mergeMessages } from "../src/core/store";
import type { StoredMessage } from "../src/core/types";

const REQUESTED_AT = "2026-12-01T00:00:00.000Z";

function message(id: string, sender: "USER" | "BOT", speaker: string, text: string): StoredMessage {
  return {
    id,
    sender,
    parts: [{ speaker, position: sender === "USER" ? "RIGHT" : "LEFT", text }],
    candidateId: null,
    time: `2026-11-28T10:0${id}:00.000Z`,
    isIntro: false,
    requestedAt: REQUESTED_AT,
  };
}

const prompt = buildPrompt(
  mergeMessages(emptyRoom("room-test-1"), [
    message("1", "USER", "Guest", "오늘도 배가 안 들어오네요."),
    message("2", "BOT", "하윤", "폭풍이 오기 전엔 늘 이래."),
  ]),
)!;

const answer = {
  episodeTitle: "제1화: 오지 않는 배",
  lines: [
    { text: "당신은 배가 오지 않는다고 말했다.", refs: [1] },
    { text: "하윤은 폭풍 전에는 늘 그렇다고 답했다.", refs: [2] },
  ],
};

function success(): Response {
  const body = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(answer) }] } }] };
  return new Response(JSON.stringify(body), { status: 200 });
}

function failure(status: number): Response {
  return new Response(JSON.stringify({ error: { code: status } }), { status });
}

// 응답을 차례로 돌려주는 가짜 fetch. Error를 넣으면 그 차례에는 요청이 실패한다.
function stubFetch(...results: (Response | Error)[]) {
  const fetchMock = vi.fn(async () => {
    const result = results.shift();
    if (result === undefined) throw new Error("준비한 응답보다 많이 불렀다");
    if (result instanceof Error) throw result;
    return result;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// 재시도 전의 대기를 실제로 기다리지 않고 넘긴다.
async function call() {
  const result = callGemini("test-key", prompt);
  await vi.runAllTimersAsync();
  return result;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("callGemini", () => {
  it("성공하면 검증을 통과한 리캡을 돌려준다", async () => {
    const fetchMock = stubFetch(success());
    expect(await call()).toMatchObject({ episodeTitle: "제1화: 오지 않는 배" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("키는 주소가 아니라 헤더로 보낸다", async () => {
    const fetchMock = stubFetch(success());
    await call();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("test-key");
    expect(init.headers).toMatchObject({ "x-goog-api-key": "test-key" });
  });

  it("HTTP 실패를 원인별 오류 코드로 바꾼다", async () => {
    const cases: [number, string][] = [
      [401, "INVALID_KEY"],
      [402, "ACCESS_DENIED"],
      [403, "ACCESS_DENIED"],
      [429, "RATE_LIMITED"],
    ];
    for (const [status, code] of cases) {
      const fetchMock = stubFetch(failure(status));
      expect(await call(), String(status)).toBe(code);
      // 기다려도 풀리지 않는 실패는 다시 부르지 않는다.
      expect(fetchMock, String(status)).toHaveBeenCalledTimes(1);
    }
  });

  it("503이면 한 번 다시 불러서, 성공하면 리캡을 돌려준다", async () => {
    const fetchMock = stubFetch(failure(503), success());
    expect(await call()).toMatchObject({ episodeTitle: "제1화: 오지 않는 배" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("다시 불러도 503이면 UNAVAILABLE이고, 더는 부르지 않는다", async () => {
    const fetchMock = stubFetch(failure(503), failure(503));
    expect(await call()).toBe("UNAVAILABLE");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("다시 불렀을 때의 실패는 그 실패의 코드로 돌려준다", async () => {
    stubFetch(failure(500), failure(429));
    expect(await call()).toBe("RATE_LIMITED");
  });

  it("503 뒤에 다시 부른 요청이 응답 없이 끝나면 혼잡으로 알린다", async () => {
    const fetchMock = stubFetch(failure(503), new TypeError("Failed to fetch"));
    expect(await call()).toBe("UNAVAILABLE");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("503 뒤에 다시 부른 요청이 30초 제한으로 끊겨도 혼잡으로 알린다", async () => {
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), ms);
      return controller.signal;
    });
    // 첫 요청은 503, 두 번째 요청은 응답하지 않다가 제한 시간에 끊긴다.
    const neverAnswers = (signal: AbortSignal) =>
      new Promise<Response>((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(failure(503))
      .mockImplementationOnce((_url: string, init: RequestInit) => neverAnswers(init.signal!));
    vi.stubGlobal("fetch", fetchMock);

    expect(await call()).toBe("UNAVAILABLE");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("503 뒤에 다시 부른 요청이 응답은 받았지만 다른 HTTP 실패면 혼잡으로 바꾸지 않는다", async () => {
    stubFetch(failure(503), failure(404));
    expect(await call()).toBe("NETWORK");
  });

  it("요청 자체가 실패하면(오프라인 등) NETWORK이고 다시 부르지 않는다", async () => {
    const fetchMock = stubFetch(new TypeError("Failed to fetch"));
    expect(await call()).toBe("NETWORK");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("응답이 근거를 대지 못하면 INVALID_OUTPUT이다", async () => {
    const noRefs = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{}" }] } }] };
    stubFetch(new Response(JSON.stringify(noRefs), { status: 200 }));
    expect(await call()).toBe("INVALID_OUTPUT");
  });
});
