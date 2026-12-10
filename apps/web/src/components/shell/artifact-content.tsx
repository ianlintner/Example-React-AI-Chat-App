/**
 * Safe renderers for the six artifact kinds. No HTML is ever injected: the
 * markdown subset below escapes input before building React elements, and
 * every other renderer uses text nodes or contract-validated URLs.
 */
import {
  artifactSchema,
  mediaAttachmentSchema,
  type Artifact,
  type MediaAttachment,
} from '@agent-chat/contract';
import { MediaAttachments } from '@/components/media/media-attachments';
import { Fragment, type ReactNode } from 'react';

/** Minimal, sanitized markdown: headings, emphasis, code, links, lists. */
export function renderMarkdown(source: string): ReactNode[] {
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flushList = () => {
    if (list.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className='list-disc space-y-1 pl-5'>
          {list}
        </ul>,
      );
      list = [];
    }
  };
  source.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trimEnd();
    if (/^\s*[-*]\s+/.test(line)) {
      list.push(<li key={index}>{inline(line.replace(/^\s*[-*]\s+/, ''))}</li>);
      return;
    }
    flushList();
    if (!line.trim()) return;
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      const Tag = (level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5') as 'h3';
      blocks.push(
        <Tag key={index} className='mt-3 font-semibold first:mt-0'>
          {inline(heading[2]!)}
        </Tag>,
      );
      return;
    }
    blocks.push(<p key={index}>{inline(line)}</p>);
  });
  flushList();
  return blocks;
}

/** Escapes by construction: only text nodes, never innerHTML. */
function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\(https?:\/\/[^)\s]+\))|(_[^_]+_)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    const token = match[0];
    if (token.startsWith('`')) {
      nodes.push(
        <code
          key={start}
          className='rounded bg-surface-2 px-1 font-mono text-xs'
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={start}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('_')) {
      nodes.push(<em key={start}>{token.slice(1, -1)}</em>);
    } else {
      const split = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      nodes.push(
        <a
          key={start}
          href={split?.[2]}
          target='_blank'
          rel='noopener noreferrer'
          className='underline underline-offset-2'
        >
          {split?.[1]}
        </a>,
      );
    }
    cursor = start + token.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

/** JSON content → accessible table. Non-tabular JSON gets a safe fallback. */
export function JsonTable({ content }: { content: string }) {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return (
      <p data-testid='artifact-table-invalid'>
        Table content is not valid JSON.
      </p>
    );
  }
  const rows: Record<string, unknown>[] = Array.isArray(value)
    ? value.filter(
        (row): row is Record<string, unknown> =>
          !!row && typeof row === 'object' && !Array.isArray(row),
      )
    : value && typeof value === 'object'
      ? [value as Record<string, unknown>]
      : [];
  if (!rows.length) {
    return (
      <p data-testid='artifact-table-invalid'>No table rows to display.</p>
    );
  }
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
  return (
    <table
      data-testid='artifact-table'
      className='w-full border-collapse text-left text-sm'
    >
      <caption className='sr-only'>Artifact table</caption>
      <thead>
        <tr>
          {columns.map(column => (
            <th
              key={column}
              scope='col'
              className='border-b border-border px-2 py-1'
            >
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            {columns.map(column => (
              <td key={column} className='border-b border-border px-2 py-1'>
                {formatCell(row[column])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function mediaAttachments(artifact: Artifact): MediaAttachment[] {
  return (artifact.attachments ?? []).flatMap(value => {
    const parsed = mediaAttachmentSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Dispatches on a validated artifact. Malformed payloads never reach here —
 * `ArtifactBody` re-validates with the frozen contract schema first.
 */
export function ArtifactBody({ artifact }: { artifact: Artifact }) {
  switch (artifact.kind) {
    case 'report':
    case 'markdown':
      return (
        <div
          data-testid='artifact-markdown'
          className='space-y-2 text-sm leading-relaxed'
        >
          {renderMarkdown(artifact.content ?? '')}
        </div>
      );
    case 'code':
      return (
        <figure data-testid='artifact-code'>
          <figcaption className='mb-1 font-mono text-xs text-fg-muted'>
            {artifact.language ?? 'text'}
          </figcaption>
          <pre className='overflow-x-auto rounded border border-border bg-surface-2 p-3 font-mono text-xs'>
            <code>{artifact.content ?? ''}</code>
          </pre>
        </figure>
      );
    case 'table':
      return <JsonTable content={artifact.content ?? ''} />;
    case 'media':
      return mediaAttachments(artifact).length ? (
        <MediaAttachments attachments={mediaAttachments(artifact)} />
      ) : (
        <p data-testid='artifact-fallback'>
          No displayable media in this artifact.
        </p>
      );
    case 'mcp-app': {
      if (!artifact.uri?.startsWith('ui://')) {
        return (
          <p data-testid='artifact-fallback'>
            This MCP App has no safe resource.
          </p>
        );
      }
      // No host resolves `ui://` to trusted HTML yet. Until one exists we show
      // a placeholder rather than a frame pointed at an untrusted URL.
      return (
        <div
          data-testid='artifact-mcp-placeholder'
          className='space-y-2 text-sm'
        >
          <p>
            Interactive MCP App: <code>{artifact.uri}</code>
          </p>
          <p className='text-fg-muted'>
            No MCP App host is available yet; the resource is not rendered.
          </p>
        </div>
      );
    }
    default:
      return <p data-testid='artifact-fallback'>Unsupported artifact.</p>;
  }
}

/** Defensive outer renderer: validate even when callers pass raw stream data. */
export function SafeArtifactBody({ data }: { data: unknown }) {
  const parsed = artifactSchema.safeParse(data);
  if (!parsed.success) {
    return (
      <p data-testid='artifact-fallback'>
        This artifact could not be displayed.
      </p>
    );
  }
  return (
    <Fragment>
      <ArtifactBody artifact={parsed.data} />
    </Fragment>
  );
}
