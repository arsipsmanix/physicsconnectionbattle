import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Physics Connection Battle",
  description: "Educational Strategy Game for Classroom",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}