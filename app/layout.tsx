import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AuthProvider from "../Components/Auth/AuthProvider";
import Sidebar from "../Components/Sidebar/Sidebar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Rizztixx Admin",
  description: "Rizztixx admin panel",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col md:flex-row overflow-x-clip">
        <AuthProvider>
          <Sidebar />
          <main className="flex-1 min-w-0 w-full">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}