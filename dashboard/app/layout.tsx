import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Control Center | Discord AI Bot",
  description: "Manage your Discord servers from one control center.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
