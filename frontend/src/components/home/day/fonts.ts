import { Bricolage_Grotesque } from "next/font/google";

/** Homepage display face (direction A, 2026-12-23): a contemporary grotesk with full Vietnamese support. */
export const displaySans = Bricolage_Grotesque({
  subsets: ["vietnamese", "latin"],
  weight: ["600", "800"],
  display: "swap",
  variable: "--font-day-display"
});
