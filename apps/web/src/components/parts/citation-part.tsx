import { citationSchema } from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';

/**
 * Contract `data-citation` part: claim-level source with a safe external link
 * and the supporting excerpt, using the Instrument Panel's citation palette.
 *
 * The payload is validated before render: `citationSchema` restricts `url` to
 * http(s), so contract-invalid parts (e.g. `javascript:` URLs, which
 * `invalidPartFixtures.citation` lists as must-reject) never reach an href.
 */
export function CitationPart({ data }: DataMessagePartProps<unknown>) {
  const parsed = citationSchema.safeParse(data);
  if (!parsed.success) return null;
  const citation = parsed.data;
  const description = citation.claim ?? citation.excerpt;
  return (
    <div
      data-testid='citation-part'
      data-citation-id={citation.citationId}
      data-source-id={citation.sourceId}
      className='my-1 rounded border border-border bg-surface-2 p-2 text-xs'
    >
      <a
        href={citation.url}
        target='_blank'
        rel='noreferrer'
        className='font-medium text-signal underline-offset-2 hover:underline'
      >
        {citation.title}
      </a>
      {citation.publisher && (
        <span className='ml-2 text-fg-muted'>{citation.publisher}</span>
      )}
      <p className='mt-1 text-fg-muted'>{description}</p>
      {citation.claim && (
        <blockquote className='mt-1 border-l-2 border-border pl-2 italic text-fg-muted'>
          {citation.excerpt}
        </blockquote>
      )}
    </div>
  );
}
