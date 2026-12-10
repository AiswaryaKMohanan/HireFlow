import type { Metadata } from "next";
import "./globals.css";
import Providers from "@/components/providers/authProvider";

export const metadata: Metadata = {
  title: "HireFlow",
  description: "Recruitment Management System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
