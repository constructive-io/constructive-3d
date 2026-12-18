import { hostLibraries } from '@constructive-3d/assets';
import { createBlockRegistry } from '@constructive-3d/react';
import { type BlockProps, composeRegistry, DocumentRenderer } from 'blocks-renderer';
import type { UIDocument } from 'blocks-schema';
import { blockRegistry as texRegistry } from 'latex2react';
import { Children, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { addStyle, onSceneChange } from './shared';

type Payload = { document: UIDocument; use?: string[] } | { diagnostics: { message: string; source?: { file: string; line: number } }[] };

addStyle(`
  .page { display: grid; grid-template-rows: auto 1fr; height: 100%; }
  .page header { padding: 16px 24px; border-bottom: 1px solid #222837; display: flex; gap: 24px; align-items: center; flex-wrap: wrap; }
  .page h1 { margin: 0; font-size: 16px; font-weight: 600; }
  .page code { color: #8aa0c8; font-size: 12px; }
  .caption { flex: 1; min-width: 240px; }
  .viewport { min-height: 0; }
`);

function Page({ props, children }: BlockProps) {
  const [caption, scene] = Children.toArray(children);
  return (
    <div className="page">
      <header>
        <div>
          <h1>{String(props.title ?? '')}</h1>
          <code>latex2js:Tex · constructive-3d:Scene</code>
        </div>
        <div className="caption">{caption}</div>
      </header>
      <section className="viewport">{scene}</section>
    </div>
  );
}

/** The blocks, with the host's own packages (`--use`) laid over the default libraries as every other host lays them. */
const registryFor = (modules: readonly unknown[], names: readonly string[]) =>
  composeRegistry({ 'constructive-3d:Page': Page }, texRegistry, createBlockRegistry(hostLibraries({ modules, moduleNames: names })));
type Shown = { payload: Payload; registry?: ReturnType<typeof registryFor>; failure?: string };

function View() {
  const [shown, setShown] = useState<Shown>();
  const [revision, setRevision] = useState(0);
  useEffect(() => onSceneChange(() => setRevision(next => next + 1)), []);
  useEffect(() => {
    let active = true;
    fetch('/document.json').then(response => response.json()).then(async (payload: Payload) => {
      const use = 'document' in payload ? payload.use ?? [] : [];
      let next: Shown;
      try {
        next = { payload, registry: registryFor(await Promise.all(use.map(address => import(/* @vite-ignore */ address))), use) };
      } catch (error) {
        next = { payload, failure: error instanceof Error ? error.message : String(error) };
      }
      if (active) setShown(next);
    });
    return () => { active = false; };
  }, [revision]);
  if (!shown) return null;
  const { payload, registry, failure } = shown;
  if (failure) return <pre role="alert" className="constructive-3d-diagnostics">{failure}</pre>;
  if ('diagnostics' in payload) {
    return (
      <pre role="alert" className="constructive-3d-diagnostics">
        {payload.diagnostics.map(({ source, message }) => (source ? `${source.file}:${source.line}: ` : '') + message).join('\n')}
      </pre>
    );
  }
  return <DocumentRenderer document={payload.document} registry={registry} />;
}

createRoot(document.getElementById('root')!).render(<View />);
