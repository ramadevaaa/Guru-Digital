import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  theme: 'neutral',
  securityLevel: 'loose',
  fontFamily: 'Plus Jakarta Sans, sans-serif',
});

export function MermaidDiagram({ code }: { code: string }) {
  const uid = useId().replace(/:/g, '');
  const [svg, setSvg] = useState<string>('');
  const [err, setErr] = useState<boolean>(false);

  useEffect(() => {
    let alive = true;
    setErr(false);
    if (!code?.trim()) return;
    mermaid
      .render(`mmd_${uid}_${Date.now()}`, code)
      .then(({ svg: rendered }) => {
        if (alive) setSvg(rendered);
      })
      .catch(() => {
        if (alive) setErr(true);
      });
    return () => {
      alive = false;
    };
  }, [code, uid]);

  if (!code?.trim()) return null;
  if (err) {
    return (
      <pre className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600 overflow-x-auto">
        {code}
      </pre>
    );
  }
  return (
    <div
      className="flex justify-center overflow-x-auto rounded-xl bg-white p-4 border border-slate-200/80"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
