const EVENT_SEPARATOR = "\n\n";
const DATA_PREFIX = "data:";

export type SseParser = {
  // 스트림 조각을 넣으면, 그 조각까지에서 완성된 이벤트의 data(JSON)를 돌려준다.
  push(chunk: Uint8Array): unknown[];
};

// 스트림 종료를 기다리지 않으려고 조각 단위로 읽는다.
export function createSseParser(): SseParser {
  // stream 옵션으로 디코딩
  const decoder = new TextDecoder();
  let unfinished = "";

  return {
    push(chunk) {
      const blocks = (unfinished + decoder.decode(chunk, { stream: true })).split(EVENT_SEPARATOR);
      unfinished = blocks.pop() ?? "";

      const events: unknown[] = [];
      for (const block of blocks) {
        const event = parseEventBlock(block);
        if (event !== undefined) events.push(event);
      }
      return events;
    },
  };
}

// data가 없거나 JSON이 아닌 이벤트는 undefined
function parseEventBlock(block: string): unknown {
  const data = block
    .split("\n")
    .filter((line) => line.startsWith(DATA_PREFIX))
    .map((line) => line.slice(DATA_PREFIX.length))
    .join("\n");
  if (data === "") return undefined;

  try {
    return JSON.parse(data);
  } catch {
    return undefined;
  }
}
