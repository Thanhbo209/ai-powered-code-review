import type { Metadata } from "next";
import { ButtonEffects } from "@/components/neumorphic";
import "@/styles/globals.css";
import "@/styles/neumorphic.css";
import "@/styles/review.css";
import "@/styles/repositories.css";

export const metadata: Metadata = {
  title: "AI Code Review",
  description: "Manage GitHub repositories and pull request reviews.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=general-sans@600,700&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap"
        />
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
