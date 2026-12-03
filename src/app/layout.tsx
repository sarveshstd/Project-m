import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PostInvalidSync } from '@/components/PostInvalidSync';

export const metadata: Metadata = {
  title: 'M-ShareAuto | Gated Community Share Auto Stand',
  description:
    'Secure invite-only M-ShareAuto community portal for gated societies with neighbour verification, masked numbers, and safety monitoring.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#111113',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('mautoshare-theme')||'light';document.documentElement.setAttribute('data-theme',t);var m=document.querySelector('meta[name="color-scheme"]');if(m)m.content=(t==='dark'?'dark':'light');}catch(e){}`,
          }}
        />
      </head>
      <body>
        <a href="#main-content" className="skip-link visually-hidden">
          Skip to main content
        </a>
        <PostInvalidSync />
        {children}
      </body>
    </html>
  );
}

