import { IoChevronForward, IoFolder, IoFolderOpen } from 'react-icons/io5';
import type { AlbumTreeNode } from '../../utils/buildAlbumTree';

type Props = {
  nodes: AlbumTreeNode[];
  expanded: Set<string>;
  selectedPath: string[];
  onToggle: (path: string[]) => void;
  onSelect: (path: string[]) => void;
  onFolderContextMenu: (path: string[], x: number, y: number) => void;
};

function pathKey(path: string[]) {
  return path.join('/');
}

export default function FolderTree({
  nodes,
  expanded,
  selectedPath,
  onToggle,
  onSelect,
  onFolderContextMenu,
}: Props) {
  const selectedKey = pathKey(selectedPath);

  function renderNodes(level: AlbumTreeNode[], depth: number) {
    return level.map((node) => {
      const key = pathKey(node.path);
      const isExpanded = expanded.has(key);
      const isSelected = selectedKey === key;
      const hasChildren = node.children.length > 0;
      const photoCount = node.album?.photosCount ?? 0;

      return (
        <div key={key}>
          {/* Two sibling buttons, not a button inside a button: the chevron
              expands the branch and the row opens it, and both are reachable
              with Tab. */}
          <div className="flex w-full items-center gap-1">
            {hasChildren ? (
              <button
                type="button"
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${node.name}`}
                onClick={() => onToggle(node.path)}
                className="ml-1 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-white/50 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                style={{ marginLeft: `${depth * 14 + 8}px` }}
              >
                <IoChevronForward
                  size={12}
                  className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                />
              </button>
            ) : (
              <span className="w-6 shrink-0" style={{ marginLeft: `${depth * 14 + 8}px` }} />
            )}
            <button
              type="button"
              aria-label={`Open folder ${node.name}`}
              aria-expanded={hasChildren ? isExpanded : undefined}
              onClick={() => onSelect(node.path)}
              onContextMenu={(event) => {
                event.preventDefault();
                onFolderContextMenu(node.path, event.clientX, event.clientY);
              }}
              className={`flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-xl px-2 py-1.5 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                isSelected
                  ? 'bg-white/15 text-white'
                  : 'text-white/75 hover:bg-white/5 hover:text-white'
              }`}
            >
              {isExpanded ? (
                <IoFolderOpen size={16} className="shrink-0 text-white/60" />
              ) : (
                <IoFolder size={16} className="shrink-0 text-white/60" />
              )}
              <span className="min-w-0 flex-1 truncate">{node.name}</span>
              {photoCount > 0 ? (
                <span className="text-[11px] text-white/70 tabular-nums">{photoCount}</span>
              ) : null}
            </button>
          </div>
          {isExpanded ? <div>{renderNodes(node.children, depth + 1)}</div> : null}
        </div>
      );
    });
  }

  return (
    <nav aria-label="Album folders" className="space-y-0.5">
      {renderNodes(nodes, 0)}
    </nav>
  );
}
