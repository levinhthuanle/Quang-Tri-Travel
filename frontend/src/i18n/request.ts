import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { enMessages, viMessages } from "../../messages";
import { mergeMessages } from "./merge-messages";
import { routing } from "./routing";

const englishWithFallback = mergeMessages(viMessages, enMessages);

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return {
    locale,
    messages: locale === "en" ? englishWithFallback : viMessages,
    timeZone: "Asia/Ho_Chi_Minh",
    onError(error) {
      if (process.env.NODE_ENV !== "production") console.error(error);
    },
    // Never render a raw key such as "home.title" (FR-007). Keys are type-checked, so this is a last resort.
    getMessageFallback: () => ""
  };
});
