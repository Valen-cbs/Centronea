import { useEffect, useState } from 'react';

export default function PageLoader() {
  const [show, setShow] = useState(false);

  // Prevenir parpadeo para transiciones instantáneas
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), 200);
    return () => clearTimeout(timer);
  }, []);

  if (!show) return null;

  return (
    <div className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-4">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-accent-500 dark:border-dm-800 dark:border-t-accent-500"></div>
    </div>
  );
}
