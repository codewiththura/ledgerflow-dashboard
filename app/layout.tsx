import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/auth-context";
import { SettingsProvider } from "@/context/settings-context";
import { AuthGuard } from "@/components/auth-guard";

export const metadata: Metadata = {
  title: "LedgerFlow",
  description: "Track sales, expenses, and revenues",
};

const themeInitScript = `
(function () {
  try {
    var mode = localStorage.getItem('ledgerflow_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (mode === 'dark' || (mode === 'system' && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full overflow-hidden antialiased"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="h-full overflow-hidden bg-background text-foreground">
        <AuthProvider>
          <SettingsProvider>
            <AuthGuard>{children}</AuthGuard>
          </SettingsProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
