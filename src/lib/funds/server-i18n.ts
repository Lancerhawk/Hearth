import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { makeT } from "@/i18n/translate";

export async function getServerT() {
  const locale = await getLocale();
  return { locale, t: makeT(await getDictionary(locale)) };
}
