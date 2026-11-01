import type { Metadata } from "next";
import { Noto_Sans_KR } from "next/font/google";
import { CartProvider } from "@/components/CartProvider";
import { DesktopHeader } from "@/components/DesktopHeader";
import "./globals.css";

const noto = Noto_Sans_KR({
  variable: "--font-noto",
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
});

export const metadata: Metadata = {
  title: "오시마켓",
  description: "덕후를 위한 굿즈 중고거래",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className={`${noto.variable} font-sans antialiased`}>
        <CartProvider>
          <DesktopHeader />
          <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-bg md:min-h-[calc(100dvh-4rem)] md:max-w-5xl md:px-6 md:pb-10">
            {children}
          </div>
        </CartProvider>
      </body>
    </html>
  );
}
