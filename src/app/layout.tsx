import type { Metadata, Viewport } from "next";
import { Almarai, IBM_Plex_Sans, IBM_Plex_Sans_Arabic, Unbounded } from "next/font/google";
import { getI18n } from "@/lib/i18n";
import "./globals.css";

const plex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-plex" });
const plexAr = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "600", "700"], variable: "--font-plex-ar" });
const almarai = Almarai({ subsets: ["arabic"], weight: "800", variable: "--font-almarai" });
const unbounded = Unbounded({ subsets: ["latin"], weight: "800", variable: "--font-unbounded" });

export const metadata: Metadata = {
  title: "Jeeran · جيران",
  description: "Building accounts, clear to everyone",
  appleWebApp: { capable: true, title: "Jeeran", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#2B2D6E",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { locale, dir } = await getI18n();
  return (
    <html
      lang={locale}
      dir={dir}
      className={`${plex.variable} ${plexAr.variable} ${almarai.variable} ${unbounded.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">{children}</div>
      </body>
    </html>
  );
}
