import { getTranslations } from "next-intl/server";
import { TripAssistantChat } from "@/components/assistant/trip-assistant-chat";
import { apiGet } from "@/lib/api/server";

type AssistantStatus = { enabled: boolean; remainingToday: number | null };

/** Whether the AI assistant is switched on. Any failure (backend down, endpoint missing) counts as "not available". */
async function assistantStatus(): Promise<AssistantStatus> {
  try {
    const status = await apiGet<Partial<AssistantStatus>>("/assistant/status");
    return {
      enabled: status.enabled === true,
      remainingToday: typeof status.remainingToday === "number" ? status.remainingToday : null
    };
  } catch {
    return { enabled: false, remainingToday: null };
  }
}

/**
 * The chat half of the trip planner (specs/007-ai-trip-assistant). The status is read on the server so a disabled
 * assistant renders its honest "under maintenance" state right away; the rule-based planner below always works.
 */
export async function TripAssistant({ question }: { question: string | null }) {
  const [status, tHome] = await Promise.all([assistantStatus(), getTranslations("home.late")]);
  return (
    <TripAssistantChat
      enabled={status.enabled}
      examples={tHome.raw("examples") as string[]}
      initialQuestion={question}
      remainingToday={status.remainingToday}
    />
  );
}
