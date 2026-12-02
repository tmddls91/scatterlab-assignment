import { callGemini, GEMINI_MODELS_URL, REQUEST_TIMEOUT_MS } from "@/core/gemini";
import { buildPrompt, cacheKeyOf, recapToStore } from "@/core/recap-ai";
import {
  DEFAULT_SETTINGS,
  GEMINI_KEY_KEY,
  recapKey,
  roomKey,
  SETTINGS_KEY,
  type KeyCheckResponse,
  type RecapRecord,
  type RecapResponse,
  type RoomRecord,
  type Settings,
} from "@/core/types";

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    // 확장 아이콘을 누르면 사이드패널이 열리게 한다.
    void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    if (reason === "install") void browser.runtime.openOptionsPage();
  });

  // 카드와 패널이 같은 방을 동시에 요청해도 Gemini는 한 번만 부른다.
  type Running = { force: boolean; result: Promise<RecapResponse> };
  const runningByRoom = new Map<string, Running>();

  function makeAiRecapOnce(roomId: string, force: boolean): Promise<RecapResponse> {
    const running = runningByRoom.get(roomId);
    // 진행 중인 요청의 결과를 같이 쓴다. 단 "다시 만들기"(force)를 일반 요청의 결과로 대신하지는 않는다.
    if (running && (running.force || !force)) return running.result;

    // 앞선 요청이 있으면 끝난 뒤에 시작한다. 두 요청이 같은 저장 키를 엇갈려 쓰지 않게 하기 위해서다.
    const previous = running?.result.catch(() => undefined) ?? Promise.resolve();
    const result = previous
      .then(() => makeAiRecap(roomId, force))
      .finally(() => {
        if (runningByRoom.get(roomId)?.result === result) runningByRoom.delete(roomId);
      });
    runningByRoom.set(roomId, { force, result });
    return result;
  }

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "recap:ai" && typeof message.roomId === "string") {
      const fallback: RecapResponse = { ok: false, code: "NETWORK" };
      void makeAiRecapOnce(message.roomId, message.force === true)
        .catch(() => fallback)
        .then(sendResponse);
      // 응답을 나중에 보낸다는 표시
      return true;
    }
    if (message?.type === "key:check" && typeof message.key === "string") {
      void checkKey(message.key).then(sendResponse);
      return true;
    }
    return false;
  });
});

async function makeAiRecap(roomId: string, force: boolean): Promise<RecapResponse> {
  const keys = [GEMINI_KEY_KEY, SETTINGS_KEY, roomKey(roomId), recapKey(roomId)];
  const stored = await browser.storage.local.get(keys);

  const apiKey = stored[GEMINI_KEY_KEY] as string | undefined;
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] as Partial<Settings>) };
  // 키가 없거나 동의하지 않았으면 Gemini 호출 X
  if (!apiKey || !settings.aiConsent) return { ok: false, code: "NO_KEY" };

  const record = stored[roomKey(roomId)] as RoomRecord | undefined;
  const prompt = record ? buildPrompt(record) : null;
  const cacheKey = record ? cacheKeyOf(record) : null;
  // 요약할 기록이 없거나, 내 메시지가 없어 닉네임을 가릴 수 없는 방. Gemini를 부르지 않는다.
  if (prompt === null || cacheKey === null) return { ok: false, code: "NO_STORY" };

  // 같은 상태의 방으로 이미 만든 리캡이 있으면 다시 부르지 않는다. 실패한 결과는 재사용하지 않고 다시 시도
  const cached = stored[recapKey(roomId)] as RecapRecord | undefined;
  if (!force && cached?.source === "ai" && cached.cacheKey === cacheKey) return { ok: true };

  const result = await callGemini(apiKey, prompt);
  const createdAt = new Date().toISOString();

  // 기다리는 사이에 "저장된 이야기 모두 지우기"로 방이 지워졌으면, 지운 대화의 요약을 다시 만들어 두지 않는다.
  const afterCall = await browser.storage.local.get(roomKey(roomId));
  if (afterCall[roomKey(roomId)] === undefined) return { ok: false, code: "NETWORK" };

  if (typeof result === "string") {
    const failed: RecapRecord = { cacheKey, source: "error", code: result, createdAt };
    // 성공한 리캡이 이미 있으면 그대로 두고, 실패는 응답으로만 알린다.
    await browser.storage.local.set({ [recapKey(roomId)]: recapToStore(cached, failed) });
    return { ok: false, code: result };
  }
  const made: RecapRecord = { cacheKey, source: "ai", ...result, createdAt };
  await browser.storage.local.set({ [recapKey(roomId)]: made });
  return { ok: true };
}

// 받은 키로 모델 목록을 불러 본다. 200이면 키가 살아 있는 것이다. 키는 여기서 저장하지 않는다.
async function checkKey(apiKey: string): Promise<KeyCheckResponse> {
  if (apiKey === "") return { ok: false };

  try {
    const response = await fetch(GEMINI_MODELS_URL, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return { ok: response.ok };
  } catch {
    return { ok: false };
  }
}
