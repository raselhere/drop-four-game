/**
 * Next.js renders routes dynamically by throwing a tagged signal when a Server
 * Component reads cookies() during prerender. Data loaders may catch failures
 * and return fallbacks, but they must let this framework signal through.
 */
export function isDynamicRenderSignal(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'digest' in error &&
    String((error as { digest?: unknown }).digest).includes('DYNAMIC_SERVER_USAGE')
  )
}
