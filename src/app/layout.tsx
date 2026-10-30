import type { Metadata } from "next";
import { Jua, Noto_Sans_KR } from "next/font/google";
import { CartProvider } from "@/components/CartProvider";
import "./globals.css";

const noto = Noto_Sans_KR({
  variable: "--font-noto",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const jua = Jua({
  variable: "--font-jua",
  subsets: ["latin"],
  weight: "400",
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
      <body className={`${noto.variable} ${jua.variable} font-sans antialiased`}>
        <CartProvider>
          <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-bg">{children}</div>
        </CartProvider>
      </body>
    </html>
  );
}
