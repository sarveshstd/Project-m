import Link from 'next/link';
import { AutoLogo } from '@/components/AutoLogo';

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="min-h-dvh flex flex-col items-center justify-center bg-slate-50 text-slate-900 px-4 text-center"
    >
      <AutoLogo className="w-12 h-12" />
      <h1 className="mt-3 text-xl font-bold text-slate-900">Wrong Turn — Page Not Found</h1>
      <p className="mt-1.5 text-xs text-slate-500 max-w-sm">
        This route doesn’t exist on the M-AutoShare Community Stand.
      </p>
      <Link
        href="/"
        className="mt-5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
      >
        Back to Auto Stand
      </Link>
    </main>
  );
}
