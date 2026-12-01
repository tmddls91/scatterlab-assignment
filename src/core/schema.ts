import { z } from "zod";

// 쓰는 필드만 검사하고 나머지는 버린다(z.object 기본 동작)

const contentSchema = z.object({
  type: z.string(),
  speakerName: z.string().nullable(),
  position: z.string(),
  text: z.string(),
});

export const messageSchema = z.object({
  id: z.string(),
  sender: z.object({ type: z.enum(["USER", "BOT"]) }),
  contents: z.array(contentSchema),
  candidateId: z.string().nullable(),
  // 정렬 기준으로 날짜로 읽히지 않는 값은 여기서 막는다.
  messageTime: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
  isIntro: z.boolean(),
});

export type ZetaMessage = z.infer<typeof messageSchema>;

// GET /rooms/{roomId}
export const roomSchema = z.object({
  id: z.string(),
  plot: z.object({
    name: z.string(),
    characters: z.array(z.object({ name: z.string(), imageUrl: z.string().nullable() })),
  }),
});

// GET /rooms/{roomId}/messages
export const messagesPageSchema = z.object({
  messages: z.array(messageSchema),
});

// POST /rooms/{roomId}/messages/stream 의 CHAT_COMPLETE 이벤트
export const chatCompleteSchema = z.object({
  event: z.literal("CHAT_COMPLETE"),
  requestMessage: messageSchema,
  replyMessage: messageSchema,
});

// PUT /rooms/{roomId}/messages/{messageId}
export const messageUpdatedSchema = z.object({
  message: messageSchema,
});

// payload는 종류별 스키마로 따로 검증
export const observedEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.enum(["room.seen", "messages.page", "message.completed", "message.updated"]),
    roomId: z.string(),
    requestedAt: z.string(),
    payload: z.unknown(),
  }),
  z.object({ type: z.literal("observe.error"), roomId: z.string(), reason: z.string() }),
]);
