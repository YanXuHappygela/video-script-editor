import { useEditor } from '../state/store';

export function SceneRail() {
  const program = useEditor((s) => s.program);
  const playhead = useEditor((s) => s.playhead);
  const seek = useEditor((s) => s.seek);

  return (
    <aside className="rail" aria-label="Scenes">
      {program.scenes.map((scene) => {
        const active = playhead >= scene.compStart && playhead < scene.compEnd;
        const gone = scene.kept.length === 0;
        const duration = Math.max(0, scene.compEnd - scene.compStart);
        return (
          <button
            key={scene.id}
            className={`rail-item ${active ? 'active' : ''} ${gone ? 'gone' : ''}`}
            onClick={() => seek(scene.compStart + 0.01)}
            title={
              gone
                ? `Scene ${scene.label} — every word was cut`
                : `Scene ${scene.label} — ${duration.toFixed(1)}s`
            }
          >
            <span>{scene.label}</span>
            <span className="rail-dur">{gone ? '—' : `${duration.toFixed(0)}s`}</span>
          </button>
        );
      })}
    </aside>
  );
}
