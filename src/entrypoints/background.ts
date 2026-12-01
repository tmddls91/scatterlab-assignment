import {
  buildGeminiRequest,
  buildPrompt,
  cacheKeyOf,
  errorCodeFor,
  GEMINI_MODEL,
  readGeminiText,
  validateAiRecap,
  type AiPrompt,
  type ValidAiRecap,
} from "@/core/recap-ai";
import {
  DEFAULT_SETTINGS,
  GEMINI_KEY_KEY,
  recapKey,
  roomKey,
  SETTINGS_KEY,
  type AiErrorCode,
  type KeyCheckResponse,
  type RecapRecord,
  type RecapResponse,
  type RoomRecord,
  type Settings,
} from "@/core/types";

const GEMINI_MODELS_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const REQUEST_TIMEOUT_MS = 30_000;

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    // 확장 아이콘을 누르면 사이드패널이 열리게 한다.
    void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    if (reason === "install") void browser.runtime.openOptionsPage();
  });

  // 카드와 패널이 같은 방을 동시에 요청해도 Gemini는 한 번만 부른다.
  const inFlightByRoom = new Map<string, Promise<RecapResponse>>();

  function makeAiRecapOnce(roomId: string, force: boolean): Promise<RecapResponse> {
    const running = inFlightByRoom.get(roomId);
    if (running) return running;

    const started = makeAiRecap(roomId, force).finally(() => inFlightByRoom.delete(roomId));
    inFlightByRoom.set(roomId, started);
    return started;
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
    if (message?.type === "key:check") {
      void checkKey().then(sendResponse);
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
  if (prompt === null || cacheKey === null) return { ok: false, code: "INVALID_OUTPUT" };

  // 같은 상태의 방으로 이미 만든 리캡이 있으면 다시 부르지 않는다. 실패한 결과는 재사용하지 않고 다시 시도
  const cached = stored[recapKey(roomId)] as RecapRecord | undefined;
  if (!force && cached?.source === "ai" && cached.cacheKey === cacheKey) return { ok: true };

  const result = await callGemini(apiKey, prompt);
  const createdAt = new Date().toISOString();

  if (typeof result === "string") {
    const failed: RecapRecord = { cacheKey, source: "error", code: result, createdAt };
    await browser.storage.local.set({ [recapKey(roomId)]: failed });
    return { ok: false, code: result };
  }
  const made: RecapRecord = { cacheKey, source: "ai", ...result, createdAt };
  await browser.storage.local.set({ [recapKey(roomId)]: made });
  return { ok: true };
}

// 성공하면 검증을 통과한 리캡을, 실패하면 오류 종류 반환 
async function callGemini(apiKey: string, prompt: AiPrompt): Promise<ValidAiRecap | AiErrorCode> {
  let response: Response;
  try {
    response = await fetch(`${GEMINI_MODELS_URL}/${GEMINI_MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(buildGeminiRequest(prompt)),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return "NETWORK";
  }
  if (!response.ok) {
    return errorCodeFor(response.status, await response.text().catch(() => ""));
  }

  const body: unknown = await response.json().catch(() => null);
  const text = readGeminiText(body);
  const recap = text === null ? null : validateAiRecap(text, prompt);
  return recap ?? "INVALID_OUTPUT";
}

// 저장된 키로 모델 목록을 불러옴 
async function checkKey(): Promise<KeyCheckResponse> {
  const stored = await browser.storage.local.get(GEMINI_KEY_KEY);
  const apiKey = stored[GEMINI_KEY_KEY] as string | undefined;
  if (!apiKey) return { ok: false };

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
