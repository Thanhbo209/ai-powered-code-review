import type { Metadata } from "next";
import localFont from "next/font/local";
import { ButtonEffects } from "@/components/neumorphic";
import "@/styles/globals.css";
import "@/styles/neumorphic.css";
import "@/styles/review.css";
import "@/styles/repositories.css";

const outfit = localFont({
  src: "./fonts/outfit/outfit-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "AI Code Review",
  description: "Manage GitHub repositories and pull request reviews.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('review-theme')==='dark')document.documentElement.classList.add('dark')}catch{}`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <ButtonEffects />
        {children}
      </body>
    </html>
  );
}
