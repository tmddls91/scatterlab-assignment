export type TargetKind =
  | "room.seen"
  | "messages.page"
  | "message.completed"
  | "message.updated";

export type Target = { kind: TargetKind; roomId: string };

type Rule = { kind: TargetKind; method: string; pattern: RegExp };

const ROOM = String.raw`^https://api\.zeta-ai\.io/v1/rooms/([^/?]+)`;

// stream이 messages/{id}보다 앞에 두기 
const RULES: Rule[] = [
  { kind: "message.completed", method: "POST", pattern: new RegExp(`${ROOM}/messages/stream$`) },
  { kind: "message.updated", method: "PUT", pattern: new RegExp(`${ROOM}/messages/([^/?]+)$`) },
  { kind: "messages.page", method: "GET", pattern: new RegExp(String.raw`${ROOM}/messages(\?.*)?$`) },
  { kind: "room.seen", method: "GET", pattern: new RegExp(`${ROOM}$`) },
];

export function matchTarget(method: string, url: string): Target | null {
  for (const rule of RULES) {
    const roomId = rule.pattern.exec(url)?.[1];
    if (roomId === undefined) continue;
    return rule.method === method ? { kind: rule.kind, roomId } : null;
  }
  return null;
}

// fetch(input, init)의 input은 문자열·URL·Request 셋 다 가능 
export function readRequest(
  input: string | URL | Request,
  init?: { method?: string },
): { method: string; url: string } {
  const isRequest = input instanceof Request;
  const url = isRequest ? input.url : String(input);
  const method = init?.method ?? (isRequest ? input.method : "GET");
  return { method: method.toUpperCase(), url };
}

const ROOM_PAGE_PATH = /^\/[a-z]{2}\/rooms\/([^/]+)$/;

export function roomIdFromPageUrl(pageUrl: string): string | null {
  if (!URL.canParse(pageUrl)) return null;
  const { hostname, pathname } = new URL(pageUrl);
  if (hostname !== "zeta-ai.io") return null;
  return ROOM_PAGE_PATH.exec(pathname)?.[1] ?? null;
}
