import type { Metadata, Viewport } from 'next';
import { Outfit, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import { CRM_BRAND } from '@/config/navigation';
import { ThemeProvider, THEME_INIT_SCRIPT } from '@/components/theme/theme-provider';
import { ToastProvider } from '@/components/ui/toast';
import { CrmShell } from '@/components/layout/crm-shell';
import './globals.css';

const fontDisplay = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const fontSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const fontMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: `${CRM_BRAND.appName} — Enterprise Business CRM`,
    template: `%s | ${CRM_BRAND.appName}`,
  },
  description: `Enterprise Customer Relationship Management platform for ${CRM_BRAND.companyName}. ${CRM_BRAND.credit}.`,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F8FA' },
    { media: '(prefers-color-scheme: dark)', color: '#0B101B' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <ThemeProvider>
          <ToastProvider>
            <CrmShell>{children}</CrmShell>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
