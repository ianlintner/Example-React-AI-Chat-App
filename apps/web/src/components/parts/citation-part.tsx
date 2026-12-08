import type { Citation } from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';

/**
 * Contract `data-citation` part: claim-level source with a safe external link
 * and the supporting excerpt, using the Instrument Panel's citation palette.
 */
export function CitationPart({ data }: DataMessagePartProps<Citation>) {
  const description = data.claim ?? data.excerpt;
  return (
    <div
      data-testid='citation-part'
      data-citation-id={data.citationId}
      data-source-id={data.sourceId}
      className='my-1 rounded border border-border bg-surface-2 p-2 text-xs'
    >
      <a
        href={data.url}
        target='_blank'
        rel='noreferrer'
        className='font-medium text-signal underline-offset-2 hover:underline'
      >
        {data.title}
      </a>
      {data.publisher && (
        <span className='ml-2 text-fg-muted'>{data.publisher}</span>
      )}
      <p className='mt-1 text-fg-muted'>{description}</p>
      {data.claim && (
        <blockquote className='mt-1 border-l-2 border-border pl-2 italic text-fg-muted'>
          {data.excerpt}
        </blockquote>
      )}
    </div>
  );
}
