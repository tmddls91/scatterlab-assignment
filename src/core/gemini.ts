import {
  buildGeminiRequest,
  errorCodeFor,
  GEMINI_MODEL,
  readGeminiText,
  validateAiRecap,
  type AiPrompt,
  type ValidAiRecap,
} from "./recap-ai";
import type { AiErrorCode } from "./types";

export const GEMINI_MODELS_URL = "https://generativelanguage.googleapis.com/v1beta/models";
export const REQUEST_TIMEOUT_MS = 30_000;
const RETRY_WAIT_MS = 2_000;

// 응답을 받지 못한 경우는 HTTP 실패와 따로 구분
type Attempt = ValidAiRecap | AiErrorCode | "NO_RESPONSE";

// background만 부른다. 키는 인자로 받아 헤더에만 싣고, 어디에도 남기지 않는다.
// 성공하면 검증을 통과한 리캡을, 실패하면 오류 종류를 돌려준다.
export async function callGemini(
  apiKey: string,
  prompt: AiPrompt,
): Promise<ValidAiRecap | AiErrorCode> {
  const first = await requestOnce(apiKey, prompt);
  if (first === "NO_RESPONSE") return "NETWORK";
  if (first !== "UNAVAILABLE") return first;

  // 혼잡(500번대)은 잠깐 뒤에 풀리기도 해서 한 번만 다시 부른다. 그래도 안 되면 사용자에게 알린다.
  await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS));
  const second = await requestOnce(apiKey, prompt);
  // 다시 부른 요청이 응답 없이 끝나면 새로 알게 된 이유가 없다. 방금 받은 혼잡 응답을 그대로 알린다(T9).
  // 응답을 받은 실패(404 등)는 그 실패의 코드를 그대로 알린다.
  return second === "NO_RESPONSE" ? "UNAVAILABLE" : second;
}

async function requestOnce(apiKey: string, prompt: AiPrompt): Promise<Attempt> {
  let response: Response;
  try {
    response = await fetch(`${GEMINI_MODELS_URL}/${GEMINI_MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(buildGeminiRequest(prompt)),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return "NO_RESPONSE";
  }
  if (!response.ok) {
    return errorCodeFor(response.status, await response.text().catch(() => ""));
  }

  const body: unknown = await response.json().catch(() => null);
  const text = readGeminiText(body);
  const recap = text === null ? null : validateAiRecap(text, prompt);
  return recap ?? "INVALID_OUTPUT";
}
