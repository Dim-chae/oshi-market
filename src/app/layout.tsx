import type { Metadata } from "next";
import { Noto_Sans_KR } from "next/font/google";
import { AuthRecoveryRedirect } from "@/components/AuthRecoveryRedirect";
import { CartProvider } from "@/components/CartProvider";
import { DesktopHeader } from "@/components/DesktopHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { devPreviewBootstrap } from "@/lib/dev-preview-bootstrap";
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
      {process.env.NODE_ENV === "development" && (
        <head><script dangerouslySetInnerHTML={{ __html: devPreviewBootstrap }} /></head>
      )}
      <body className={`${noto.variable} font-sans antialiased md:bg-card`}>
        <CartProvider>
          <AuthRecoveryRedirect />
          <DesktopHeader />
          <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-bg md:min-h-[calc(100dvh-8rem)] md:max-w-5xl md:bg-card md:px-6 md:pb-16">
            {children}
          </div>
          <SiteFooter />
        </CartProvider>
      </body>
    </html>
  );
}
