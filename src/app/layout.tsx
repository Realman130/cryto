import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LINK Portfolio Dashboard",
  description: "Quản lý đầu tư LINK với Supabase + Vercel"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
