import type { Metadata } from "next";
// 1. Import font từ Google (có sẵn trong Next.js)
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// 2. Cấu hình font
const inter = Inter({ 
  subsets: ["latin"],
  variable: "--font-sans", // Đặt biến để Tailwind dùng nếu cần
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({ 
  subsets: ["latin"],
  variable: "--font-mono",
  display: 'swap',
});

export const metadata: Metadata = {
  title: "LINK Portfolio Pro",
  description: "Premium Dashboard quản lý danh mục đầu tư",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body
        // 3. Áp dụng font và màu nền tối (trùng với màu nền page.tsx)
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans bg-[#0a0a0c] text-slate-200 antialiased selection:bg-indigo-500/30`}
      >
        {children}
      </body>
    </html>
  );
}